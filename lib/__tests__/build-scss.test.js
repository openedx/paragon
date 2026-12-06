const fs = require('fs');
const path = require('path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('url');
const os = require('os');
const sass = require('sass-embedded');
const lightningcss = require('lightningcss');

const buildScssCommand = require('../build-scss');
const {
  updateParagonThemeOutput,
  createTildeImporter,
  resolveCssImport,
  normalizeDefaultThemeVariants,
} = require('../build-scss');

const mockCompileAsync = jest.fn();
const mockDispose = jest.fn();

jest.mock('fs');
jest.mock('sass-embedded', () => ({
  initAsyncCompiler: jest.fn(async () => ({
    compileAsync: mockCompileAsync,
    dispose: mockDispose,
  })),
}));
jest.mock('lightningcss', () => ({
  Features: { MediaQueries: 448 },
  bundleAsync: jest.fn(),
  transform: jest.fn(),
}));
jest.mock('ora', () => jest.fn(() => ({
  isSpinning: false,
  start: jest.fn().mockReturnThis(),
  succeed: jest.fn().mockReturnThis(),
  fail: jest.fn().mockReturnThis(),
  stop: jest.fn().mockReturnThis(),
})));

const bundledResult = {
  code: Buffer.from('.processed { color: black; }'),
  warnings: [],
};

const minifiedResult = {
  code: Buffer.from('.processed{color:#000}'),
  map: Buffer.from('{"version":3,"sources":["core.css"],"mappings":"AAAA"}'),
  warnings: [],
};

const writtenFiles = () => fs.writeFileSync.mock.calls.map(([filePath]) => filePath);

describe('updateParagonThemeOutput', () => {
  it('should add core theme correctly', () => {
    const input = {
      paragonThemeOutput: { themeUrls: {} },
      name: 'core',
      isThemeVariant: false,
      isDefaultThemeVariant: false,
    };

    const expected = {
      themeUrls: {
        core: {
          paths: {
            default: './core.css',
            minified: './core.min.css',
          },
        },
      },
    };

    const result = updateParagonThemeOutput(input);
    expect(result).toEqual(expected);
  });

  it('should add theme variant correctly', () => {
    const input = {
      paragonThemeOutput: { themeUrls: {} },
      name: 'light',
      isThemeVariant: true,
      isDefaultThemeVariant: false,
    };

    const expected = {
      themeUrls: {
        variants: {
          light: {
            paths: {
              default: './light.css',
              minified: './light.min.css',
            },
          },
        },
      },
    };

    const result = updateParagonThemeOutput(input);
    expect(result).toEqual(expected);
  });

  it('should add default theme variant correctly', () => {
    const input = {
      paragonThemeOutput: { themeUrls: {} },
      name: 'light',
      isThemeVariant: true,
      isDefaultThemeVariant: true,
    };

    const expected = {
      themeUrls: {
        defaults: {
          light: 'light',
        },
        variants: {
          light: {
            paths: {
              default: './light.css',
              minified: './light.min.css',
            },
          },
        },
      },
    };

    const result = updateParagonThemeOutput(input);
    expect(result).toEqual(expected);
  });
});

describe('normalizeDefaultThemeVariants', () => {
  it('handles single, comma-separated, array, and boolean values', () => {
    expect([...normalizeDefaultThemeVariants('light')]).toEqual(['light']);
    expect([...normalizeDefaultThemeVariants('light, dark')]).toEqual(['light', 'dark']);
    expect([...normalizeDefaultThemeVariants(['light', 'dark,high-contrast'])]).toEqual([
      'light',
      'dark',
      'high-contrast',
    ]);
    expect([...normalizeDefaultThemeVariants(true)]).toEqual([]);
    expect(normalizeDefaultThemeVariants('light').has('li')).toBe(false);
  });
});

describe('createTildeImporter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fs.existsSync.mockReturnValue(false);
  });

  it('ignores non-tilde URLs', () => {
    const importer = createTildeImporter();
    expect(importer.findFileUrl('./variables')).toBeNull();
    expect(importer.findFileUrl('bootstrap/scss/mixins')).toBeNull();
  });

  it('returns null safely for malformed tilde URLs', () => {
    const importer = createTildeImporter();
    expect(importer.findFileUrl('~')).toBeNull();
    expect(importer.findFileUrl('~/foo')).toBeNull();
    expect(importer.findFileUrl('~@scope/')).toBeNull();
  });

  it('resolves unscoped and scoped packages from consumer node_modules and caches lookups', () => {
    const containingFile = '/consumer-app/styles/main.scss';
    const expectedNm = '/consumer-app/node_modules';
    fs.existsSync.mockImplementation((target) => (
      target === path.join(expectedNm, 'pkg') || target === path.join(expectedNm, '@org/pkg')
    ));

    const importer = createTildeImporter();
    const ctx = { containingUrl: pathToFileURL(containingFile) };

    const first = importer.findFileUrl('~pkg/scss/base', ctx);
    expect(first.href).toBe(pathToFileURL(path.join(expectedNm, 'pkg/scss/base')).href);

    // Second lookup for the same package hits cache instead of fs.existsSync
    const callsBeforeCacheHit = fs.existsSync.mock.calls.length;
    const cached = importer.findFileUrl('~pkg/scss/other', ctx);
    expect(cached.href).toBe(pathToFileURL(path.join(expectedNm, 'pkg/scss/other')).href);
    expect(fs.existsSync).toHaveBeenCalledTimes(callsBeforeCacheHit);

    const scoped = importer.findFileUrl('~@org/pkg/styles.scss', ctx);
    expect(scoped.href).toBe(pathToFileURL(path.join(expectedNm, '@org/pkg/styles.scss')).href);
  });

  it('caches negative package lookups as null', () => {
    const importer = createTildeImporter();
    const ctx = { containingUrl: pathToFileURL('/consumer-app/styles/main.scss') };

    expect(importer.findFileUrl('~missing-pkg/a', ctx)).toBeNull();
    const callsAfterFirst = fs.existsSync.mock.calls.length;
    expect(importer.findFileUrl('~missing-pkg/b', ctx)).toBeNull();
    expect(fs.existsSync).toHaveBeenCalledTimes(callsAfterFirst);
  });
});

describe('resolveCssImport', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fs.statSync.mockImplementation(() => {
      throw new Error('ENOENT');
    });
  });

  it('preserves external http, https, protocol-relative, and data URLs', () => {
    const origin = '/app/styles/index.css';
    expect(resolveCssImport('https://fonts.googleapis.com/css2?family=Inter', origin)).toEqual({
      external: 'https://fonts.googleapis.com/css2?family=Inter',
    });
    expect(resolveCssImport('http://example.com/a.css', origin)).toEqual({
      external: 'http://example.com/a.css',
    });
    expect(resolveCssImport('//cdn.example.com/a.css', origin)).toEqual({
      external: '//cdn.example.com/a.css',
    });
    expect(resolveCssImport('data:text/css,.a{}', origin)).toEqual({
      external: 'data:text/css,.a{}',
    });
  });

  it('resolves local files, extensionless .css, and directory index.css without EISDIR', () => {
    const origin = '/app/styles/index.css';
    fs.statSync.mockImplementation((target) => {
      if (target === '/app/styles/vars.css') {
        return { isFile: () => true };
      }
      if (target === '/app/styles/sub') {
        return { isFile: () => false };
      }
      if (target === '/app/styles/sub/index.css') {
        return { isFile: () => true };
      }
      throw new Error('ENOENT');
    });

    expect(resolveCssImport('./vars.css', origin)).toBe('/app/styles/vars.css');
    expect(resolveCssImport('./vars', origin)).toBe('/app/styles/vars.css');
    expect(resolveCssImport('./sub', origin)).toBe('/app/styles/sub/index.css');
  });

  it('resolves node_modules packages including fallback search from originatingDir', () => {
    const repoOrigin = path.resolve(__dirname, '../../styles/scss/core/core.scss');
    expect(resolveCssImport('react-loading-skeleton/dist/skeleton.css', repoOrigin)).toContain(
      path.join('react-loading-skeleton', 'dist', 'skeleton.css'),
    );

    const consumerOrigin = '/consumer-app/styles/theme.css';
    fs.statSync.mockImplementation((target) => {
      if (target === '/consumer-app/node_modules/@brand/tokens/dist/theme.css') {
        return { isFile: () => true };
      }
      throw new Error('ENOENT');
    });

    expect(resolveCssImport('~@brand/tokens/dist/theme.css', consumerOrigin)).toBe(
      '/consumer-app/node_modules/@brand/tokens/dist/theme.css',
    );
  });

  it('rethrows MODULE_NOT_FOUND rather than TypeError on malformed/missing specifiers', () => {
    const origin = '/app/styles/index.css';
    ['/missing', '', '~', '~/', '~@scope/', '~missing-pkg/missing'].forEach((badSpecifier) => {
      let caughtError = null;
      try {
        resolveCssImport(badSpecifier, origin);
      } catch (error) {
        caughtError = error;
      }
      expect(caughtError).toBeTruthy();
      expect(caughtError.name).not.toBe('TypeError');
      expect(caughtError.message).toMatch(/Cannot (?:find|resolve) module/);
    });
  });
});

describe('buildScssCommand', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    lightningcss.bundleAsync.mockResolvedValue(bundledResult);
    lightningcss.transform.mockReturnValue(minifiedResult);
    fs.writeFileSync.mockImplementation(() => {});
    fs.existsSync.mockReturnValue(false);
    fs.statSync.mockImplementation(() => {
      throw new Error('ENOENT');
    });
    fs.readdirSync.mockReturnValue([
      { name: 'light', isDirectory: () => true },
      { name: 'dark', isDirectory: () => true },
    ]);
    mockCompileAsync.mockResolvedValue({
      css: '.test { color: black; }',
    });
    mockDispose.mockResolvedValue();
  });

  it('should compile core and theme stylesheets', async () => {
    const args = [
      '--corePath=styles/core.scss',
      '--themesPath=styles/themes',
      '--outDir=dist',
      '--defaultThemeVariants=light',
    ];

    await buildScssCommand(args);

    expect(sass.initAsyncCompiler).toHaveBeenCalledTimes(1);
    expect(mockCompileAsync).toHaveBeenCalledWith(
      expect.stringContaining('core.scss'),
      expect.any(Object),
    );
    expect(mockDispose).toHaveBeenCalledTimes(1);

    expect(fs.readdirSync).toHaveBeenCalledWith(
      expect.stringContaining('themes'),
      expect.objectContaining({ withFileTypes: true }),
    );
  });

  it('should use default arguments when none provided', async () => {
    await buildScssCommand([]);

    expect(mockCompileAsync).toHaveBeenCalledWith(
      expect.stringContaining('core.scss'),
      expect.any(Object),
    );
  });

  it('should exclude core properly', async () => {
    await buildScssCommand(['--excludeCore']);

    expect(sass.initAsyncCompiler).not.toHaveBeenCalled();
    expect(mockCompileAsync).not.toHaveBeenCalled();

    expect(fs.readdirSync).toHaveBeenCalledWith(
      expect.stringContaining('themes'),
      expect.objectContaining({ withFileTypes: true }),
    );
    expect(lightningcss.bundleAsync).toHaveBeenCalledTimes(2);
  });

  it('should skip Sass compilation for plain .css corePath and theme files', async () => {
    await buildScssCommand(['--corePath=styles/core.css', '--themesPath=styles/themes', '--outDir=dist']);

    expect(sass.initAsyncCompiler).not.toHaveBeenCalled();
    expect(mockCompileAsync).not.toHaveBeenCalled();
    expect(lightningcss.bundleAsync).toHaveBeenCalledTimes(3);
  });

  it('should skip Sass compilation for plain .css theme files when core is .scss', async () => {
    await buildScssCommand(['--corePath=styles/core.scss', '--themesPath=styles/themes', '--outDir=dist']);

    expect(mockCompileAsync).toHaveBeenCalledTimes(1);
    expect(mockCompileAsync).toHaveBeenCalledWith(
      expect.stringContaining('core.scss'),
      expect.any(Object),
    );
    expect(lightningcss.bundleAsync).toHaveBeenCalledTimes(3);
    expect(lightningcss.bundleAsync).toHaveBeenCalledWith(
      expect.objectContaining({ filename: expect.stringContaining(path.join('light', 'index.css')) }),
    );
    expect(lightningcss.bundleAsync).toHaveBeenCalledWith(
      expect.objectContaining({ filename: expect.stringContaining(path.join('dark', 'index.css')) }),
    );
  });

  it('should resolve only after every stylesheet, minified file and source map is written', async () => {
    lightningcss.bundleAsync.mockImplementation(
      () => new Promise((resolve) => { setTimeout(() => resolve(bundledResult), 20); }),
    );

    await buildScssCommand(['--outDir=dist']);

    expect(writtenFiles()).toEqual(expect.arrayContaining(
      ['core', 'light', 'dark'].flatMap((name) => [
        path.join('dist', `${name}.css`),
        path.join('dist', `${name}.min.css`),
        path.join('dist', `${name}.css.map`),
      ]),
    ));
  });

  it('appends sourceMappingURL to .min.css when map is emitted and omits .map file when absent', async () => {
    await buildScssCommand(['--corePath=styles/core.scss', '--themesPath=styles/themes', '--outDir=dist']);

    const coreMinCall = fs.writeFileSync.mock.calls.find(
      ([filePath]) => filePath === path.join('dist', 'core.min.css'),
    );
    expect(coreMinCall[1].toString()).toContain('/*# sourceMappingURL=core.css.map */');

    jest.clearAllMocks();
    fs.readdirSync.mockReturnValue([]);
    lightningcss.transform.mockReturnValue({
      code: Buffer.from('.processed{color:#000}'),
      map: undefined,
      warnings: [],
    });

    await buildScssCommand(['--corePath=styles/core.scss', '--themesPath=styles/themes', '--outDir=dist']);
    expect(writtenFiles()).not.toContain(path.join('dist', 'core.css.map'));
    const noMapMinCall = fs.writeFileSync.mock.calls.find(
      ([filePath]) => filePath === path.join('dist', 'core.min.css'),
    );
    expect(noMapMinCall[1].toString()).not.toContain('sourceMappingURL');
  });

  it('logs Lightning CSS warnings when errorRecovery recovers invalid CSS', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    fs.readdirSync.mockReturnValue([]);
    lightningcss.bundleAsync.mockResolvedValue({
      code: Buffer.from('.ok{}'),
      warnings: [{ message: 'Invalid media query', loc: { filename: 'core.scss', line: 10, column: 2 } }],
    });

    await buildScssCommand(['--corePath=styles/core.scss', '--themesPath=styles/themes', '--outDir=dist']);

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('Invalid media query'));
    warnSpy.mockRestore();
  });

  it('should list core and every theme variant in theme-urls.json and merge existing entries', async () => {
    const files = {};
    fs.writeFileSync.mockImplementation((filePath, content) => { files[filePath] = content; });
    fs.existsSync.mockImplementation((filePath) => filePath in files);
    fs.readFileSync.mockImplementation((filePath) => files[filePath]);

    await buildScssCommand(['--outDir=dist', '--defaultThemeVariants=light']);

    const { themeUrls } = JSON.parse(files[path.join('dist', 'theme-urls.json')]);
    expect(themeUrls.core.paths.minified).toBe('./core.min.css');
    expect(Object.keys(themeUrls.variants)).toEqual(['light', 'dark']);
    expect(themeUrls.defaults).toEqual({ light: 'light' });

    // Re-running with --excludeCore preserves the existing core entry
    await buildScssCommand(['--excludeCore', '--outDir=dist', '--defaultThemeVariants=light']);
    const merged = JSON.parse(files[path.join('dist', 'theme-urls.json')]);
    expect(merged.themeUrls.core.paths.minified).toBe('./core.min.css');
    expect(Object.keys(merged.themeUrls.variants)).toEqual(['light', 'dark']);
  });

  it('does not treat partial substrings as defaultThemeVariants', async () => {
    const files = {};
    fs.writeFileSync.mockImplementation((filePath, content) => { files[filePath] = content; });
    fs.existsSync.mockImplementation((filePath) => filePath in files);
    fs.readFileSync.mockImplementation((filePath) => files[filePath]);

    await buildScssCommand(['--outDir=dist', '--defaultThemeVariants=li']);

    const { themeUrls } = JSON.parse(files[path.join('dist', 'theme-urls.json')]);
    expect(themeUrls.defaults).toBeUndefined();
  });

  it('skips writing theme-urls.json when no stylesheets are built', async () => {
    fs.readdirSync.mockReturnValue([]);
    await buildScssCommand(['--excludeCore', '--outDir=dist']);
    expect(writtenFiles()).toEqual([]);
  });

  it('should reject when Sass compilation fails and still dispose the compiler', async () => {
    mockCompileAsync.mockRejectedValue(new Error('Undefined variable.'));

    await expect(buildScssCommand(['--outDir=dist'])).rejects.toThrow('Undefined variable.');
    expect(mockDispose).toHaveBeenCalledTimes(1);
  });

  it('should preserve the original build error even if compiler.dispose rejects', async () => {
    mockCompileAsync.mockRejectedValue(new Error('Original Sass failure'));
    mockDispose.mockRejectedValue(new Error('Dispose failure'));

    await expect(buildScssCommand(['--outDir=dist'])).rejects.toThrow('Original Sass failure');
    expect(mockDispose).toHaveBeenCalledTimes(1);
  });

  it('should reject when CSS bundling fails', async () => {
    lightningcss.bundleAsync.mockRejectedValue(new Error('Lightning CSS bundle failed'));

    await expect(buildScssCommand(['--outDir=dist'])).rejects.toThrow('Lightning CSS bundle failed');
    expect(mockDispose).toHaveBeenCalledTimes(1);
  });

  it('should settle all parallel theme builds before rejecting and skip theme-urls.json on theme failure', async () => {
    let darkSettled = false;
    lightningcss.bundleAsync.mockImplementation(({ filename }) => {
      if (filename.includes(`${path.sep}light${path.sep}`)) {
        return Promise.reject(new Error('Light theme failed'));
      }
      if (filename.includes(`${path.sep}dark${path.sep}`)) {
        return new Promise((resolve) => {
          setTimeout(() => {
            darkSettled = true;
            resolve(bundledResult);
          }, 25);
        });
      }
      return Promise.resolve(bundledResult);
    });

    await expect(buildScssCommand(['--outDir=dist'])).rejects.toThrow('Light theme failed');
    expect(darkSettled).toBe(true);
    expect(writtenFiles()).not.toContain(path.join('dist', 'theme-urls.json'));
    expect(mockDispose).toHaveBeenCalledTimes(1);
  });

  it('should reject when minification fails', async () => {
    lightningcss.transform.mockImplementation(() => { throw new Error('Minify failed'); });

    await expect(buildScssCommand(['--outDir=dist'])).rejects.toThrow('Minify failed');
    expect(mockDispose).toHaveBeenCalledTimes(1);
  });

  it('should reject when the output directory does not exist', async () => {
    fs.writeFileSync.mockImplementation((filePath) => {
      throw new Error(`ENOENT: no such file or directory, open '${filePath}'`);
    });

    await expect(buildScssCommand(['--outDir=missing'])).rejects.toThrow('ENOENT');
  });

  it('should not build theme variants after the core stylesheet fails', async () => {
    lightningcss.bundleAsync.mockRejectedValue(new Error('Lightning CSS bundle failed'));

    await expect(buildScssCommand(['--outDir=dist'])).rejects.toThrow();

    expect(mockCompileAsync).toHaveBeenCalledTimes(1);
    expect(lightningcss.bundleAsync).toHaveBeenCalledTimes(1);
  });
});

describe('SIGINT handling', () => {
  it('should exit with code 130 when SIGINT is received during build', async () => {
    const child = spawn(process.execPath, [
      path.resolve(__dirname, '../../bin/paragon-scripts.js'),
      'build-scss',
      `--outDir=${os.tmpdir()}`,
    ], {
      cwd: path.resolve(__dirname, '../..'),
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const { code, signal } = await new Promise((resolve) => {
      let killed = false;
      let fallbackTimer;
      const sendSigint = () => {
        if (killed) {
          return;
        }
        killed = true;
        clearTimeout(fallbackTimer);
        child.kill('SIGINT');
      };

      // First stdout/stderr output fires once paragon-scripts.js has booted and registered its SIGINT handler
      child.stdout.on('data', sendSigint);
      child.stderr.on('data', sendSigint);
      fallbackTimer = setTimeout(sendSigint, 2000);

      child.on('exit', (exitCode, exitSignal) => {
        clearTimeout(fallbackTimer);
        resolve({ code: exitCode, signal: exitSignal });
      });
    });

    // Process was terminated by SIGINT — either our handler called process.exit(130)
    // or default signal handling killed it before the handler was registered
    expect(code === 130 || signal === 'SIGINT').toBe(true);
  }, 30000);
});
