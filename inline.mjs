import {readFileSync,writeFileSync} from 'node:fs'
const template=readFileSync('dist/index.html','utf8')
const script=template.match(/<script type="module"[^>]+src="\.\/([^"]+)"[^>]*><\/script>/)
const style=template.match(/<link rel="stylesheet"[^>]+href="\.\/([^"]+)"[^>]*>/)
if(!script||!style)throw Error('Missing Vite entry or stylesheet')
const code=readFileSync('dist/'+script[1],'utf8').replaceAll('</script','<\\/script')
const css=readFileSync('dist/'+style[1],'utf8')
// Show the loading indicator while the browser receives the embedded city.
const page=template.replace(script[0],'')
  .replace(style[0],()=>'<style>'+css+'</style>')
  .replace('</body>',()=>'<script type="module">'+code+'</script></body>')
if(page.includes('/assets/'))throw Error('Asset still external')
writeFileSync('index.html',page)
writeFileSync('Omni-Man.html',page)
