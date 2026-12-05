import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { writeFile } from 'node:fs/promises'
import path from 'node:path'

const SPECS_DIR = fileURLToPath(new URL('./src/diagram/specs', import.meta.url))

// Dev-only: lets the diagram editor write its spec back to src/diagram/specs/<slug>.json.
function diagramSave(): Plugin {
  return {
    name: 'diagram-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__diagram/save', (req, res) => {
        const fail = (code: number, msg: string) => {
          res.statusCode = code
          res.end(msg)
        }
        if (req.method !== 'POST') return fail(405, 'POST only')
        // JSON content type forces a CORS preflight, so other websites can't write here.
        if (req.headers['content-type'] !== 'application/json') return fail(415, 'expected application/json')
        const origin = req.headers.origin
        if (origin && new URL(origin).host !== req.headers.host) return fail(403, 'bad origin')

        let body = ''
        req.on('data', (c) => {
          body += c
          if (body.length > 2_000_000) req.destroy()
        })
        req.on('end', async () => {
          try {
            const { slug, spec } = JSON.parse(body)
            if (typeof slug !== 'string' || !/^[a-z0-9][a-z0-9-]{0,80}$/.test(slug)) throw new Error('bad slug')
            if (!spec || !Array.isArray(spec.nodes)) throw new Error('bad spec')
            await writeFile(path.join(SPECS_DIR, `${slug}.json`), JSON.stringify(spec, null, 2) + '\n')
            res.end('ok')
          } catch (e) {
            fail(400, (e as Error).message)
          }
        })
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), diagramSave()],
  // Serve the untouched AWS asset drop directly — icons resolve at /aws-icons/...
  // with no copying or symlinking. NOTE: this makes a `public/` folder inert.
  publicDir: fileURLToPath(new URL('./assets', import.meta.url)),
  // Left on (the default) so `pnpm build` / `pnpm preview` produce a working
  // self-contained site. It only costs the 23MB copy when you actually build;
  // `pnpm dev` serves straight from assets/ either way.
  server: { port: 5273 },
})
