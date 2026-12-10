const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'public');
const files=new Set(fs.readdirSync(root).filter(name=>/\.(html|css|js|json)$/.test(name)));
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8'};
function createServer(){return http.createServer((req,res)=>{
 let name;try{name=decodeURIComponent(new URL(req.url,'http://localhost').pathname).slice(1)||'index.html';}catch{res.writeHead(400).end();return;}
 if(!['GET','HEAD'].includes(req.method)||!files.has(name)){res.writeHead(404).end('Not found');return;}
 res.writeHead(200,{'Content-Type':types[path.extname(name)],'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'"});
 if(req.method==='HEAD')res.end();else fs.createReadStream(path.join(root,name)).pipe(res);
});}
if(require.main===module){const port=Number(process.env.PORT||8790);createServer().listen(port,'127.0.0.1',()=>console.log('철교안 학습 페이지 http://127.0.0.1:'+port));}
module.exports={createServer};
