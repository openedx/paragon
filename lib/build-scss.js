const fs = require('fs');
const { pathToFileURL, fileURLToPath } = require('url');
const path = require('path');
const minimist = require('minimist');
const chalk = require('chalk');
const ora = require('ora');
const { capitalize } = require('./utils');

const paragonThemeOutputFilename = 'theme-urls.json';
const externalUrlPattern = /^(?:https?:)?\/\/|^data:/i;
const packageNamePattern = /^(?:@[^/]+\/[^/]+|[^@/][^/]*)/;
const isSassFile = (filePath) => /\.s[ac]ss$/i.test(filePath);

// Lazy-load native dependencies so importing this module (e.g. via CLI help or jsdom tests)
// does not eagerly load @bufbuild/protobuf or native bindings when CSS compilation is not run.
// eslint-disable-next-line global-require
const loadSass = () => require('sass-embedded');
// eslint-disable-next-line global-require
const loadLightningCss = () => require('lightningcss');

/**
 * Extracts the npm package name (including optional `@scope/`) from an import specifier.
 *
 * @param {string} specifier - Bare or `~`-stripped package specifier.
 * @returns {string | null} Package name or `null` if the specifier cannot be a package name.
 */
const extractPackageName = (specifier) => {
  if (!specifier) {
    return null;
  }
  const match = specifier.match(packageNamePattern);
  return match ? match[0] : null;
};

/**
 * Returns true if `filePath` exists and is a regular file (not a directory).
 *
 * @param {string} filePath - Path to check.
 * @returns {boolean} Whether `filePath` is an existing regular file.
 */
const isExistingFile = (filePath) => {
  try {
    return fs.statSync(filePath).isFile();
  } catch (error) {
    return false;
  }
};

/**
 * Collects candidate `node_modules` directories starting from `startDirs` (walking upward)
 * followed by Node's built-in module resolution paths for `packageName`.
 *
 * @param {Array<string>} startDirs - Directories to search upward from (e.g. originating file dir, cwd).
 * @param {string} packageName - Target package name.
 * @returns {Array<string>} Deduplicated list of candidate `node_modules` directories.
 */
const getNodeModulesSearchPaths = (startDirs, packageName) => {
  const seen = new Set();
  const searchPaths = [];
  const addPath = (candidate) => {
    if (candidate && !seen.has(candidate)) {
      seen.add(candidate);
      searchPaths.push(candidate);
    }
  };

  startDirs.filter(Boolean).forEach((startDir) => {
    let currentDir = path.resolve(startDir);
    let searching = true;
    while (searching) {
      addPath(path.join(currentDir, 'node_modules'));
      const parentDir = path.dirname(currentDir);
      if (parentDir === currentDir) {
        searching = false;
      } else {
        currentDir = parentDir;
      }
    }
  });

  (require.resolve.paths(packageName) || []).forEach(addPath);
  return searchPaths;
};

/**
 * Normalizes `--defaultThemeVariants` CLI values into a Set of theme variant names.
 *
 * @param {string | Array<string> | boolean} value - Parsed minimist option value.
 * @returns {Set<string>} Normalized set of default theme variant names.
 */
const normalizeDefaultThemeVariants = (value) => {
  if (Array.isArray(value)) {
    return new Set(
      value
        .flatMap((entry) => (typeof entry === 'string' ? entry.split(',') : []))
        .map((variant) => variant.trim())
        .filter(Boolean),
    );
  }
  if (typeof value === 'string') {
    return new Set(
      value
        .split(',')
        .map((variant) => variant.trim())
        .filter(Boolean),
    );
  }
  return new Set();
};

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
    findFileUrl(url, context) {
      if (!url.startsWith('~')) {
        return null;
      }
      const specifier = url.substring(1);
      const packageName = extractPackageName(specifier);
      if (!packageName) {
        return null;
      }

      const startDir = context && context.containingUrl && context.containingUrl.protocol === 'file:'
        ? path.dirname(fileURLToPath(context.containingUrl))
        : process.cwd();
      const cacheKey = `${startDir}\0${packageName}`;

      let dir = packageDirCache.get(cacheKey);
      if (dir === undefined) {
        const searchPaths = getNodeModulesSearchPaths([startDir, process.cwd()], packageName);
        dir = searchPaths.find((nodeModules) => fs.existsSync(path.join(nodeModules, packageName))) || null;
        packageDirCache.set(cacheKey, dir);
      }
      return dir ? pathToFileURL(path.join(dir, specifier)) : null;
    },
  };
};

/**
 * Resolves CSS `@import` specifiers for Lightning CSS, preserving external URLs and
 * supporting relative files as well as `node_modules` (and `~`-prefixed) package imports.
 *
 * @param {string} specifier - Import specifier from `@import`.
 * @param {string} originatingFile - Path to the CSS file containing the import.
 * @returns {string | { external: string }} Resolved file path or external import descriptor.
 */
const resolveCssImport = (specifier, originatingFile) => {
  if (!specifier || !specifier.trim()) {
    const emptyError = new Error(`Cannot find module '${specifier}'`);
    emptyError.code = 'MODULE_NOT_FOUND';
    throw emptyError;
  }

  if (externalUrlPattern.test(specifier)) {
    return { external: specifier };
  }

  const originatingDir = path.dirname(originatingFile);
  const localBase = path.resolve(originatingDir, specifier);
  const localCandidates = [localBase, `${localBase}.css`, path.join(localBase, 'index.css')];
  const localMatch = localCandidates.find(isExistingFile);
  if (localMatch) {
    return localMatch;
  }

  const cleanSpecifier = specifier.startsWith('~') ? specifier.substring(1) : specifier;
  if (!cleanSpecifier) {
    const emptyPkgError = new Error(`Cannot find module '${specifier}'`);
    emptyPkgError.code = 'MODULE_NOT_FOUND';
    throw emptyPkgError;
  }
  try {
    return require.resolve(cleanSpecifier, { paths: [originatingDir, process.cwd()] });
  } catch (error) {
    // Fallback for packages whose `exports` map omits CSS subpaths or when linked from a consumer repo.
    const packageName = extractPackageName(cleanSpecifier);
    if (packageName) {
      const searchPaths = getNodeModulesSearchPaths([originatingDir, process.cwd()], packageName);
      for (let i = 0; i < searchPaths.length; i += 1) {
        const nm = searchPaths[i];
        const pkgCandidates = [path.join(nm, cleanSpecifier), path.join(nm, `${cleanSpecifier}.css`)];
        const pkgMatch = pkgCandidates.find(isExistingFile);
        if (pkgMatch) {
          return pkgMatch;
        }
      }
    }
    throw error;
  }
};

/**
 * Logs non-fatal Lightning CSS warnings so dropped/recovered rules remain visible.
 *
 * @param {string} name - Stylesheet identifier.
 * @param {Array<object>} warnings - Lightning CSS warning objects.
 */
const logLightningWarnings = (name, warnings) => {
  if (!warnings || warnings.length === 0) {
    return;
  }
  warnings.forEach((warning) => {
    const location = warning.loc
      ? `${warning.loc.filename}:${warning.loc.line}:${warning.loc.column}`
      : 'unknown location';
    // eslint-disable-next-line no-console
    console.warn(chalk.yellow(`[${name}] Lightning CSS warning (${location}): ${warning.message}`));
  });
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
 * @param {boolean} [args.useSpinner=true] - whether to render an interactive spinner for this stylesheet
 * @returns {Promise<void>} Resolves once all files are written; rejects if any step fails.
 */
const compileAndWriteStyleSheets = async ({
  name,
  stylesPath,
  outDir,
  sassCompiler,
  sassImporter,
  useSpinner = true,
}) => {
  const compilationSpinner = useSpinner
    ? ora(`Compilation for ${capitalize(name)} stylesheet...`).start()
    : null;

  try {
    let compiledCss = null;
    if (isSassFile(stylesPath)) {
      const compiler = sassCompiler || loadSass();
      const compiledStyleSheet = await compiler.compileAsync(stylesPath, {
        importers: [sassImporter || createTildeImporter()],
        // For now we can't resolve these warnings as we need to upgrade our 'bootstrap' dependency to do so:
        silenceDeprecations: ['abs-percent', 'color-functions', 'import', 'global-builtin', 'if-function'],
      });
      compiledCss = compiledStyleSheet.css;
    }

    const lightningcss = loadLightningCss();
    const resolvedEntryPath = path.resolve(stylesPath);
    // errorRecovery preserves pre-existing non-standard CSS (e.g. CSS Modules `:export` and legacy rules)
    // rather than aborting builds, matching PostCSS's fault tolerance while surfacing warnings below.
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
    logLightningWarnings(name, bundledResult.warnings);

    if (compilationSpinner) {
      compilationSpinner.succeed(`Successfully compiled ${capitalize(name)} theme stylesheet`);
    }
    fs.writeFileSync(path.join(outDir, `${name}.css`), bundledResult.code);

    const minifiedResult = lightningcss.transform({
      filename: `${name}.css`,
      code: bundledResult.code,
      errorRecovery: true,
      minify: true,
      sourceMap: true,
    });
    logLightningWarnings(`${name}.min`, minifiedResult.warnings);

    const minCssPath = path.join(outDir, `${name}.min.css`);
    if (minifiedResult.map) {
      const mapFilename = `${name}.css.map`;
      fs.writeFileSync(path.join(outDir, mapFilename), minifiedResult.map);
      fs.writeFileSync(
        minCssPath,
        Buffer.concat([
          Buffer.from(minifiedResult.code),
          Buffer.from(`\n/*# sourceMappingURL=${mapFilename} */\n`),
        ]),
      );
    } else {
      fs.writeFileSync(minCssPath, minifiedResult.code);
    }

    if (useSpinner) {
      ora().succeed(chalk.underline.bold.green(`Successfully built stylesheet for ${capitalize(name)} theme!\n`));
    }
  } catch (error) {
    if (compilationSpinner && compilationSpinner.isSpinning) {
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

  const defaultVariants = normalizeDefaultThemeVariants(defaultThemeVariants);
  const themeDirs = fs.readdirSync(themesPath, { withFileTypes: true })
    .filter((item) => item.isDirectory());

  const needsSass = !excludeCore && isSassFile(corePath);
  let sassCompiler = null;
  let sassImporter = null;
  let buildError = null;
  const builtEntries = [];

  try {
    if (needsSass) {
      sassCompiler = await loadSass().initAsyncCompiler();
      sassImporter = createTildeImporter();
    }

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

    // Theme variants CSS (compiled concurrently; settle all before propagating any error)
    if (themeDirs.length === 1) {
      const [themeDir] = themeDirs;
      await compileAndWriteStyleSheets({
        name: themeDir.name,
        stylesPath: path.join(themesPath, themeDir.name, 'index.css'),
        outDir,
      });
    } else if (themeDirs.length > 1) {
      const batchSpinner = ora(`Compiling ${themeDirs.length} theme variant stylesheets...`).start();
      const results = await Promise.allSettled(themeDirs.map((themeDir) => compileAndWriteStyleSheets({
        name: themeDir.name,
        stylesPath: path.join(themesPath, themeDir.name, 'index.css'),
        outDir,
        useSpinner: false,
      })));

      const firstFailure = results.find((result) => result.status === 'rejected');
      if (firstFailure) {
        if (batchSpinner.isSpinning) {
          batchSpinner.fail('Failed to build one or more theme variant stylesheets.');
        }
        throw firstFailure.reason;
      }
      batchSpinner.succeed(`Successfully built ${themeDirs.length} theme variant stylesheets!`);
    }

    themeDirs.forEach((themeDir) => {
      builtEntries.push({
        name: themeDir.name,
        isThemeVariant: true,
        isDefaultThemeVariant: defaultVariants.has(themeDir.name),
      });
    });

    if (builtEntries.length > 0) {
      const themeUrlsPath = path.join(outDir, paragonThemeOutputFilename);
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
  } catch (error) {
    buildError = error;
    throw error;
  } finally {
    if (sassCompiler) {
      await sassCompiler.dispose().catch((disposeError) => {
        if (!buildError) {
          throw disposeError;
        }
      });
    }
  }
}

module.exports = buildScssCommand;
module.exports.updateParagonThemeOutput = updateParagonThemeOutput;
module.exports.createTildeImporter = createTildeImporter;
module.exports.resolveCssImport = resolveCssImport;
module.exports.normalizeDefaultThemeVariants = normalizeDefaultThemeVariants;
