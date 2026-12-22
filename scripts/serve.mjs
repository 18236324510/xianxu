import http from 'node:http'
import fs from 'node:fs'
http
  .createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    fs.createReadStream('local/release/index.html').pipe(res)
  })
  .listen(5180, '127.0.0.1', () => console.log('http://127.0.0.1:5180/'))
