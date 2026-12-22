import { build } from 'esbuild'
export async function bundle(entry) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    platform: 'browser',
    write: false,
    loader: {
      '.txt': 'text',
      '.wasm': 'binary',
      '.bin': 'binary',
      '.mp3': 'base64',
      '.m4a': 'base64',
      '.svg': 'text',
      '.mesh': 'binary',
      '.png': 'dataurl',
    },
    define: { 'process.env.NODE_ENV': '"production"' },
    target: 'chrome110',
    legalComments: 'inline',
  })
  return result.outputFiles[0].text
}
