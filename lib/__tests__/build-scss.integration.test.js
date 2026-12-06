const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const fs = require('fs');
const os = require('os');
const path = require('path');

const execFileAsync = promisify(execFile);

describe('buildScssCommand integration', () => {
  let tmpRoot;

  beforeEach(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'paragon-build-scss-int-'));
  });

  afterEach(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('compiles real SCSS core and CSS themes, preserves external @import, expands @custom-media, and links source maps', async () => {
    const coreDir = path.join(tmpRoot, 'scss');
    const themesDir = path.join(tmpRoot, 'themes');
    const lightDir = path.join(themesDir, 'light');
    const outDir = path.join(tmpRoot, 'dist');

    fs.mkdirSync(coreDir, { recursive: true });
    fs.mkdirSync(lightDir, { recursive: true });
    fs.mkdirSync(outDir, { recursive: true });

    const corePath = path.join(coreDir, 'core.scss');
    fs.writeFileSync(
      corePath,
      [
        '@import "https://fonts.googleapis.com/css2?family=Inter";',
        '@custom-media --bp-sm (min-width: 576px);',
        '$primary: #123456;',
        '.btn { color: $primary; }',
        '@media (--bp-sm) { .btn { padding: 8px; } }',
      ].join('\n'),
    );

    fs.writeFileSync(
      path.join(lightDir, 'vars.css'),
      ':root { --pgn-color-primary: #123456; }\n',
    );
    fs.writeFileSync(
      path.join(lightDir, 'index.css'),
      '@import "./vars.css";\n',
    );

    await execFileAsync(process.execPath, [
      path.resolve(__dirname, '../../bin/paragon-scripts.js'),
      'build-scss',
      `--corePath=${corePath}`,
      `--themesPath=${themesDir}`,
      `--outDir=${outDir}`,
      '--defaultThemeVariants=light',
    ], {
      cwd: path.resolve(__dirname, '../..'),
    });

    const coreCss = fs.readFileSync(path.join(outDir, 'core.css'), 'utf8');
    const coreMinCss = fs.readFileSync(path.join(outDir, 'core.min.css'), 'utf8');
    const coreMap = JSON.parse(fs.readFileSync(path.join(outDir, 'core.css.map'), 'utf8'));

    expect(coreCss).toContain('https://fonts.googleapis.com/css2?family=Inter');
    expect(coreCss).toContain('@media (min-width: 576px)');
    expect(coreCss).not.toContain('@custom-media');
    expect(coreMinCss).toContain('https://fonts.googleapis.com/css2?family=Inter');
    expect(coreMinCss).toContain('/*# sourceMappingURL=core.css.map */');
    expect(coreMap.version).toBe(3);
    expect(coreMap.mappings.length).toBeGreaterThan(0);

    const lightCss = fs.readFileSync(path.join(outDir, 'light.css'), 'utf8');
    const lightMinCss = fs.readFileSync(path.join(outDir, 'light.min.css'), 'utf8');
    const lightMap = JSON.parse(fs.readFileSync(path.join(outDir, 'light.css.map'), 'utf8'));

    expect(lightCss).toContain('--pgn-color-primary: #123456');
    expect(lightMinCss).toContain('/*# sourceMappingURL=light.css.map */');
    expect(lightMap.version).toBe(3);
    expect(lightMap.mappings.length).toBeGreaterThan(0);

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
});
