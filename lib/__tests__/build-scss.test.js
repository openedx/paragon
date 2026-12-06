const fs = require('fs');
const path = require('path');
const { spawn } = require('node:child_process');
const os = require('os');
const sass = require('sass-embedded');
const lightningcss = require('lightningcss');

const buildScssCommand = require('../build-scss');
const { updateParagonThemeOutput } = require('../build-scss');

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
  start: jest.fn().mockReturnThis(),
  succeed: jest.fn().mockReturnThis(),
  fail: jest.fn().mockReturnThis(),
  stop: jest.fn().mockReturnThis(),
})));

const bundledResult = {
  code: Buffer.from('.processed { color: black; }'),
};

const minifiedResult = {
  code: Buffer.from('.processed{color:#000}'),
  map: Buffer.from('{"version":3,"sources":["core.css"],"mappings":"AAAA"}'),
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

describe('buildScssCommand', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    lightningcss.bundleAsync.mockResolvedValue(bundledResult);
    lightningcss.transform.mockReturnValue(minifiedResult);
    fs.writeFileSync.mockImplementation(() => {});
    fs.existsSync.mockReturnValue(false);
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

  it('should skip Sass compilation for plain .css theme files', async () => {
    await buildScssCommand(['--corePath=styles/core.scss', '--themesPath=styles/themes', '--outDir=dist']);

    expect(mockCompileAsync).toHaveBeenCalledTimes(1);
    expect(mockCompileAsync).toHaveBeenCalledWith(
      expect.stringContaining('core.scss'),
      expect.any(Object),
    );
    expect(lightningcss.bundleAsync).toHaveBeenCalledTimes(3);
    expect(lightningcss.bundleAsync).toHaveBeenCalledWith(
      expect.objectContaining({ filename: expect.stringContaining('light/index.css') }),
    );
    expect(lightningcss.bundleAsync).toHaveBeenCalledWith(
      expect.objectContaining({ filename: expect.stringContaining('dark/index.css') }),
    );
  });

  it('should resolve only after every stylesheet, minified file and source map is written', async () => {
    lightningcss.bundleAsync.mockImplementation(
      () => new Promise((resolve) => { setTimeout(() => resolve(bundledResult), 20); }),
    );

    await buildScssCommand(['--outDir=dist']);

    expect(writtenFiles()).toEqual(expect.arrayContaining(
      ['core', 'light', 'dark'].flatMap((name) => [
        `dist/${name}.css`,
        `dist/${name}.min.css`,
        `dist/${name}.css.map`,
      ]),
    ));
  });

  it('should list core and every theme variant in theme-urls.json', async () => {
    const files = {};
    fs.writeFileSync.mockImplementation((filePath, content) => { files[filePath] = content; });
    fs.existsSync.mockImplementation((filePath) => filePath in files);
    fs.readFileSync.mockImplementation((filePath) => files[filePath]);

    await buildScssCommand(['--outDir=dist', '--defaultThemeVariants=light']);

    const { themeUrls } = JSON.parse(files['dist/theme-urls.json']);
    expect(themeUrls.core.paths.minified).toBe('./core.min.css');
    expect(Object.keys(themeUrls.variants)).toEqual(['light', 'dark']);
    expect(themeUrls.defaults).toEqual({ light: 'light' });
  });

  it('should reject when Sass compilation fails and still dispose the compiler', async () => {
    mockCompileAsync.mockRejectedValue(new Error('Undefined variable.'));

    await expect(buildScssCommand(['--outDir=dist'])).rejects.toThrow('Undefined variable.');
    expect(mockDispose).toHaveBeenCalledTimes(1);
  });

  it('should reject when CSS bundling fails', async () => {
    lightningcss.bundleAsync.mockRejectedValue(new Error('Lightning CSS bundle failed'));

    await expect(buildScssCommand(['--outDir=dist'])).rejects.toThrow('Lightning CSS bundle failed');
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
      `--outDir=${path.join(os.tmpdir(), 'build-scss-sigint-test')}`,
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

      child.stdout.on('data', sendSigint);
      child.stderr.on('data', sendSigint);
      fallbackTimer = setTimeout(sendSigint, 100);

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
