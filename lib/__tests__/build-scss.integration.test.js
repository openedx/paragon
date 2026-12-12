const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('fs');
const os = require('os');
const path = require('path');

const execFileAsync = promisify(execFile);

const runBuildScss = (args) => execFileAsync(process.execPath, [
  path.resolve(__dirname, '../../bin/paragon-scripts.js'),
  'build-scss',
  ...args,
], {
  cwd: path.resolve(__dirname, '../..'),
});

describe('buildScssCommand integration', () => {
  let tmpRoot;
  let coreDir;
  let themesDir;
  let outDir;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'paragon-build-scss-int-'));
    coreDir = path.join(tmpRoot, 'scss');
    themesDir = path.join(tmpRoot, 'themes');
    outDir = path.join(tmpRoot, 'dist');
    fs.mkdirSync(coreDir, { recursive: true });
    fs.mkdirSync(path.join(themesDir, 'light'), { recursive: true });
    fs.mkdirSync(outDir, { recursive: true });

    fs.writeFileSync(path.join(themesDir, 'light', 'vars.css'), ':root { --pgn-color-primary: #123456; }\n');
    fs.writeFileSync(
      path.join(themesDir, 'light', 'index.css'),
      '@import "./vars.css";\n:root { --pgn-color-secondary: #654321; }\n',
    );
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('compiles SCSS core and CSS themes into CSS, minified CSS, source maps and theme-urls.json', async () => {
    const corePath = path.join(coreDir, 'core.scss');
    fs.writeFileSync(corePath, [
      '@custom-media --bp-sm (min-width: 576px);',
      '$primary: #123456;',
      '.btn { color: $primary; margin-left: 0; }',
      '@media (--bp-sm) { .btn { padding: 8px; } }',
      '.link { color: blue; }',
      '.btn { margin-inline-start: 0; color: $primary; }',
    ].join('\n'));

    await runBuildScss([
      `--corePath=${corePath}`,
      `--themesPath=${themesDir}`,
      `--outDir=${outDir}`,
      '--defaultThemeVariants=light',
    ]);

    const coreCss = fs.readFileSync(path.join(outDir, 'core.css'), 'utf8');
    // Repeated selectors are merged into the first rule and repeated declarations removed.
    // Three `.btn` rules remain: the merged root rule, plus one in each @media block below.
    expect(coreCss.match(/\.btn\s*\{/g)).toHaveLength(3);
    expect(coreCss).toMatch(/\.btn\s*\{\s*margin-left: 0;\s*margin-inline-start: 0;\s*color: #123456;\s*\}/);
    // Custom media is expanded, and the original query is preserved alongside it.
    expect(coreCss).toContain('@media (min-width: 576px)');
    expect(coreCss).toContain('@media (--bp-sm)');

    expect(fs.existsSync(path.join(outDir, 'core.min.css'))).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(outDir, 'core.css.map'), 'utf8')).version).toBe(3);

    const lightCss = fs.readFileSync(path.join(outDir, 'light.css'), 'utf8');
    expect(lightCss).toContain('--pgn-color-primary: #123456');
    expect(lightCss).toContain('--pgn-color-secondary: #654321');
    expect(lightCss).not.toContain('@import');

    const themeUrls = JSON.parse(fs.readFileSync(path.join(outDir, 'theme-urls.json'), 'utf8'));
    expect(themeUrls).toEqual({
      themeUrls: {
        core: { paths: { default: './core.css', minified: './core.min.css' } },
        defaults: { light: 'light' },
        variants: {
          light: { paths: { default: './light.css', minified: './light.min.css' } },
        },
      },
    });
  }, 30000);

  it('builds a brand core that imports an external URL after a local stylesheet', async () => {
    // Mirrors brands such as Indigo, which import a local CSS file and then a web font.
    const fontUrl = 'https://fonts.googleapis.com/css2?family=Inter';
    fs.writeFileSync(path.join(coreDir, 'local.css'), '.local { color: red; }\n');
    const corePath = path.join(coreDir, 'core.scss');
    fs.writeFileSync(corePath, [
      '@import "local.css";',
      `@import url("${fontUrl}");`,
      '.brand { color: blue; }',
    ].join('\n'));

    await runBuildScss([
      `--corePath=${corePath}`,
      `--themesPath=${themesDir}`,
      `--outDir=${outDir}`,
    ]);

    const coreCss = fs.readFileSync(path.join(outDir, 'core.css'), 'utf8');
    // The external import is kept and hoisted to the top, ahead of the inlined local stylesheet.
    expect(coreCss.trimStart().startsWith(`@import url("${fontUrl}")`)).toBe(true);
    expect(coreCss).toContain('.local');
    expect(coreCss.indexOf('.local')).toBeLessThan(coreCss.indexOf('.brand'));

    const coreMinCss = fs.readFileSync(path.join(outDir, 'core.min.css'), 'utf8');
    expect(coreMinCss).toContain(fontUrl);
  }, 30000);
});
