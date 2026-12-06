const fs = require('fs');
const lightningcss = require('lightningcss');
const { pathToFileURL } = require('url');
const path = require('path');
const minimist = require('minimist');
const chalk = require('chalk');
const ora = require('ora');
const { capitalize } = require('./utils');

const paragonThemeOutputFilename = 'theme-urls.json';
const isSassFile = (filePath) => /\.s[ac]ss$/i.test(filePath);
// Lazy-load sass-embedded so importing this module (e.g. via CLI help or jsdom tests)
// does not eagerly load @bufbuild/protobuf when Sass compilation is not needed.
// eslint-disable-next-line global-require
const loadSass = () => require('sass-embedded');

/**
 * Updates `paragonThemeOutput` object with appropriate name and URLs.
 *
 * @param {object} args
 * @param {object} args.paragonThemeOutput Object containing the `themeUrls` pointing
 *  to the core and theme variant CSS files.
 * @param {string} args.name Name of the theme variant.
 * @param {boolean} args.isThemeVariant Indicates whether the stylesheet is a theme variant.
 * @param {boolean} args.isDefaultThemeVariant Indicates whether the stylesheet is a default theme variant.
 *
 * @returns Updated paragonThemeOutput object.
 */
const updateParagonThemeOutput = ({
  paragonThemeOutput,
  name,
  isThemeVariant,
  isDefaultThemeVariant,
}) => {
  const themeOutput = { ...paragonThemeOutput };

  // Check if the theme variant is a default theme variant. If so, add it to `defaults`.
  if (isThemeVariant && isDefaultThemeVariant) {
    if (!themeOutput.themeUrls.defaults) {
      themeOutput.themeUrls.defaults = {};
    }
    themeOutput.themeUrls.defaults[name] = name;
  }

  if (isThemeVariant) {
    themeOutput.themeUrls.variants = {
      ...themeOutput.themeUrls.variants,
      [name]: {
        paths: {
          default: `./${name}.css`,
          minified: `./${name}.min.css`,
        },
      },
    };
  } else {
    themeOutput.themeUrls[name] = {
      paths: {
        default: `./${name}.css`,
        minified: `./${name}.min.css`,
      },
    };
  }

  return themeOutput;
};

/**
 * Creates a reusable Sass importer that redirects URLs starting with `~` to `node_modules`,
 * caching resolved package directories across imports.
 *
 * @returns {object} Sass importer configuration.
 */
const createTildeImporter = () => {
  const packageDirCache = new Map();

  return {
    findFileUrl(url) {
      if (!url.startsWith('~')) {
        return null;
      }
      const specifier = url.substring(1);
      // The package name is an optional '@scope/' prefix followed by one more path segment.
      const packageName = specifier.match(/^(?:@[^/]+\/)?[^/]+/)[0];
      let dir = packageDirCache.get(packageName);
      if (dir === undefined) {
        const searchPaths = require.resolve.paths(packageName) || [];
        dir = searchPaths.find((nodeModules) => fs.existsSync(path.join(nodeModules, packageName))) || null;
        packageDirCache.set(packageName, dir);
      }
      return dir ? pathToFileURL(path.join(dir, specifier)) : null;
    },
  };
};

/**
 * Resolves CSS `@import` specifiers for Lightning CSS, supporting relative files
 * as well as `node_modules` (and `~`-prefixed) package imports.
 *
 * @param {string} specifier - Import specifier from `@import`.
 * @param {string} originatingFile - Path to the CSS file containing the import.
 * @returns {string} Resolved file path.
 */
const resolveCssImport = (specifier, originatingFile) => {
  const originatingDir = path.dirname(originatingFile);
  const localCandidate = path.resolve(originatingDir, specifier);
  if (fs.existsSync(localCandidate)) {
    return localCandidate;
  }

  const cleanSpecifier = specifier.startsWith('~') ? specifier.substring(1) : specifier;
  try {
    return require.resolve(cleanSpecifier, { paths: [originatingDir, process.cwd()] });
  } catch (error) {
    // Fallback for packages whose `exports` map omits CSS subpaths.
    const packageName = cleanSpecifier.match(/^(?:@[^/]+\/)?[^/]+/)[0];
    const searchPaths = require.resolve.paths(packageName) || [];
    const nodeModulesDir = searchPaths.find((nm) => fs.existsSync(path.join(nm, cleanSpecifier)));
    if (nodeModulesDir) {
      return path.join(nodeModulesDir, cleanSpecifier);
    }
    throw error;
  }
};

/**
 * Compiles a stylesheet (Sass -> CSS if `.scss`/`.sass`, or CSS directly) and bundles/minifies
 * it with Lightning CSS:
 * 1. Resulting CSS file (`<name>.css`)
 * 2. Minified version (`<name>.min.css`)
 * 3. External source map (`<name>.css.map`)
 *
 * @param {object} args
 * @param {string} args.name - base name of the resulting files
 * @param {string} args.stylesPath - path to the stylesheet to be compiled
 * @param {string} args.outDir - indicates where to output compiled files
 * @param {object} [args.sassCompiler] - shared sass-embedded async compiler instance
 * @param {object} [args.sassImporter] - shared tilde importer instance
 * @returns {Promise<void>} Resolves once all files are written; rejects if any step fails.
 */
const compileAndWriteStyleSheets = async ({
  name,
  stylesPath,
  outDir,
  sassCompiler,
  sassImporter,
}) => {
  const compilationSpinner = ora(`Compilation for ${capitalize(name)} stylesheet...`).start();

  try {
    let compiledCss = null;
    if (isSassFile(stylesPath)) {
      const compiler = sassCompiler || loadSass();
      const compiledStyleSheet = await compiler.compileAsync(stylesPath, {
        importers: [sassImporter || createTildeImporter()],
        // For now we can't resolve these warnings as we need to upgrade our 'bootstrap' dependency to do so:
        silenceDeprecations: ['abs-percent', 'color-functions', 'import', 'mixed-decls', 'global-builtin', 'legacy-js-api'],
      });
      compiledCss = compiledStyleSheet.css;
    }

    const resolvedEntryPath = path.resolve(stylesPath);
    const bundledResult = await lightningcss.bundleAsync({
      filename: stylesPath,
      drafts: { customMedia: true },
      include: lightningcss.Features.MediaQueries,
      errorRecovery: true,
      minify: false,
      sourceMap: false,
      resolver: {
        resolve: resolveCssImport,
        read(filePath) {
          if (compiledCss !== null && path.resolve(filePath) === resolvedEntryPath) {
            return compiledCss;
          }
          return fs.readFileSync(filePath, 'utf8');
        },
      },
    });

    compilationSpinner.succeed(`Successfully compiled ${capitalize(name)} theme stylesheet`);
    fs.writeFileSync(`${outDir}/${name}.css`, bundledResult.code);

    const minifiedResult = lightningcss.transform({
      filename: `${name}.css`,
      code: bundledResult.code,
      drafts: { customMedia: true },
      include: lightningcss.Features.MediaQueries,
      errorRecovery: true,
      minify: true,
      sourceMap: true,
    });

    fs.writeFileSync(`${outDir}/${name}.css.map`, minifiedResult.map || '');
    fs.writeFileSync(`${outDir}/${name}.min.css`, minifiedResult.code);

    ora().succeed(chalk.underline.bold.green(`Successfully built stylesheet for ${capitalize(name)} theme!\n`));
  } catch (error) {
    if (compilationSpinner.isSpinning) {
      compilationSpinner.stop();
    }
    ora().fail(chalk.bold(`Failed to build stylesheets for ${capitalize(name)}: ${error.message}`));
    throw error;
  }
};

/**
 * Builds SCSS stylesheets based on the provided command arguments.
 *
 * @param {Array<string>} commandArgs - Command line arguments for building SCSS stylesheets.
 */
async function buildScssCommand(commandArgs) {
  const defaultArgs = {
    corePath: path.resolve(process.cwd(), 'styles/scss/core/core.scss'),
    excludeCore: false,
    themesPath: path.resolve(process.cwd(), 'styles/css/themes'),
    outDir: './dist',
    defaultThemeVariants: 'light',
  };

  const {
    corePath,
    excludeCore,
    themesPath,
    outDir,
    defaultThemeVariants,
  } = minimist(commandArgs, { default: defaultArgs, boolean: ['excludeCore'] });

  const themeDirs = fs.readdirSync(themesPath, { withFileTypes: true })
    .filter((item) => item.isDirectory());

  const needsSass = (!excludeCore && isSassFile(corePath))
    || themeDirs.some((themeDir) => isSassFile(`${themesPath}/${themeDir.name}/index.css`));

  const sassCompiler = needsSass ? await loadSass().initAsyncCompiler() : null;
  const sassImporter = needsSass ? createTildeImporter() : null;
  const builtEntries = [];

  try {
    // Core CSS (built first so core failures abort before building theme variants)
    if (!excludeCore) {
      await compileAndWriteStyleSheets({
        name: 'core',
        stylesPath: corePath,
        outDir,
        sassCompiler,
        sassImporter,
      });
      builtEntries.push({
        name: 'core',
        isThemeVariant: false,
        isDefaultThemeVariant: false,
      });
    }

    // Theme variants CSS (compiled concurrently)
    await Promise.all(themeDirs.map(async (themeDir) => {
      await compileAndWriteStyleSheets({
        name: themeDir.name,
        stylesPath: `${themesPath}/${themeDir.name}/index.css`,
        outDir,
        sassCompiler,
        sassImporter,
      });
    }));

    themeDirs.forEach((themeDir) => {
      builtEntries.push({
        name: themeDir.name,
        isThemeVariant: true,
        isDefaultThemeVariant: defaultThemeVariants.includes(themeDir.name),
      });
    });

    if (builtEntries.length > 0) {
      const themeUrlsPath = `${outDir}/${paragonThemeOutputFilename}`;
      let paragonThemeOutput = fs.existsSync(themeUrlsPath)
        ? JSON.parse(fs.readFileSync(themeUrlsPath, 'utf8'))
        : { themeUrls: {} };

      builtEntries.forEach((entry) => {
        paragonThemeOutput = updateParagonThemeOutput({
          paragonThemeOutput,
          ...entry,
        });
      });

      fs.writeFileSync(themeUrlsPath, `${JSON.stringify(paragonThemeOutput, null, 2)}\n`);
    }
  } finally {
    if (sassCompiler) {
      await sassCompiler.dispose();
    }
  }
}

module.exports = buildScssCommand;
module.exports.updateParagonThemeOutput = updateParagonThemeOutput;
