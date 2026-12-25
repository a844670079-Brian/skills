import {build} from 'esbuild'
await build({entryPoints:['src/app.jsx'],outfile:'public/app.js',bundle:true,minify:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'}})

