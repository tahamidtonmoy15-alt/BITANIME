(function(){
var BA=window.__BA178=window.__BA178||{},cfg=BA.config,BR=BA.bridge,CK=BA.state.CLOUD_LOCKS_KEY;
var AK="bitanime_cloud_assign_v178",QK="ba178_cloud_quota_v178",LK="bitanime_v1759_bleach_2026_poster_v1";
var BAL=185874,BMAL=60636,FMAL=60602,NN="Needs the native app";
var cache=null,quota=null,ctx=null,inited=false,bound=false;
function g(k){try{return JSON.parse(localStorage.getItem(k)||"null")}catch(_){return null}}
function sv(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(_){return false}}
function dl(k){try{localStorage.removeItem(k)}catch(_){}}
function n(x,f){var v=Number(x);return isFinite(v)?v:(f||0)}
function o(x){return x&&typeof x==="object"&&!Array.isArray(x)}
function esc(x){return cfg.esc(x)}
function nat(){try{return BR?BR.getNative():null}catch(_){return null}}
function root(){try{var s=BR.getDriveStatus();return(s&&s.rootFolder)||"BITANIME CLOUD"}catch(_){return"BITANIME CLOUD"}}
function fmt(v){v=n(v,0);if(v<=0)return"0 B";var u=["B","KB","MB","GB"],i=0;while(v>=1024&&i<3){v/=1024;i++}return v.toFixed(1)+" "+u[i]}
function blank(){return{version:1,updatedAt:0,posters:{},episodes:{}}}
function stamp(al,si,ep,t){return{description:"BA "+n(al,0)+" S"+(n(si,0)+1)+" E"+n(ep,0),appProperties:{bitanimeManaged:"1",anilistId:String(n(al,0)),seasonNum:String(n(si,0)+1),epNum:String(n(ep,0)),animeTitle:t||""}}}
function cp(p){if(!o(p)||!p.poster||!n(p.anilistId,0))return null;return{anilistId:n(p.anilistId,0),poster:p.poster,title:p.title||"",updatedAt:n(p.updatedAt,0),driveFile:p.driveFile||null}}
function ce(x){if(!o(x))return null;return{driveFileId:x.driveFileId||"",fileName:x.fileName||"",title:x.title||"",updatedAt:n(x.updatedAt,0),driveFile:x.driveFile||null}}
function newest(d,k,c){if(!c)return;var p=d[k];if(!p||n(c.updatedAt,0)>=n(p.updatedAt,0))d[k]=c}
function merge(dst,src){
if(!o(src))return dst;
if(o(src.posters))Object.keys(src.posters).forEach(function(k){newest(dst.posters,k,cp(src.posters[k]))});
if(o(src.episodes))Object.keys(src.episodes).forEach(function(al){var s2=src.episodes[al];if(!o(s2))return;dst.episodes[al]=dst.episodes[al]||{};Object.keys(s2).forEach(function(si){var s3=s2[si];if(!o(s3))return;dst.episodes[al][si]=dst.episodes[al][si]||{};Object.keys(s3).forEach(function(ep){newest(dst.episodes[al][si],ep,ce(s3[ep]))})})});
return dst}
function readBridge(){try{if(BR&&typeof BR.loadPermanentCloudOverrides==="function"){var r=BR.loadPermanentCloudOverrides();if(!r)return null;var v=typeof r==="string"?JSON.parse(r):r;return o(v)?v:null}}catch(_){}return null}
function driveBackupUserSync(obj){
var p=o(obj)?obj:getAssignments();
p=Object.assign({},p,{build:cfg.APP_BUILD});
var j="";try{j=JSON.stringify(p)}catch(_){return{ok:false,bridge:false}}
var r={ok:false,bridge:false};
try{if(BR&&typeof BR.savePermanentCloudOverrides==="function")r.bridge=Boolean(BR.savePermanentCloudOverrides(p))}catch(_){r.bridge=false}
r.ok=r.bridge;return r}
function persist(v){v.updatedAt=Date.now();cache=v;sv(AK,v);sv(CK,{posters:v.posters,episodes:v.episodes,updatedAt:v.updatedAt});var b=driveBackupUserSync(v);return b}
function done(v){var b=persist(v);render();return{ok:true,backup:b}}
function mergeCloudAssignments(){
try{
migrateLegacyKeys();
var m=blank();merge(m,g(AK));merge(m,g(CK));merge(m,readBridge());
m.updatedAt=Date.now();cache=m;sv(AK,m);sv(CK,{posters:m.posters,episodes:m.episodes,updatedAt:m.updatedAt});driveBackupUserSync(m);
return m;
}catch(_){if(!cache)cache=blank();return cache}}
function leg(raw){
if(raw==null)return null;
var s=(raw||"").trim();if(!s)return null;
try{var v=JSON.parse(s);if(o(v))return{poster:v.poster||""}}catch(_){}
if(/^https?:\/\//i.test(s))return{poster:s};
return null}
function lockB(poster,title){return{anilistId:BAL,poster:poster,title:title,updatedAt:Date.now(),driveFile:stamp(BAL,0,0,title)}}
function migrateLegacyKeys(){
var changed=false,cur=blank();merge(cur,g(AK));
try{
var raw=localStorage.getItem(LK);
if(raw){var pv=leg(raw);if(pv&&pv.poster){cur.posters[String(BAL)]=lockB(pv.poster);changed=true}dl(LK)}
var keys=[];
for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k&&k.indexOf("al:185736")===0)keys.push(k)}
keys.forEach(function(kk){
var p2=leg(localStorage.getItem(kk));
if(p2&&p2.poster){cur.posters[String(BAL)]=lockB(p2.poster);changed=true}
else{var v=g(kk);if(o(v)&&o(v.episodes)){var rem={episodes:{},updatedAt:Date.now()};rem.episodes[String(BAL)]=v.episodes;merge(cur,rem);changed=true}}
dl(kk)});
}catch(_){}
if(changed)persist(cur)
return changed}
function norm(t){return BA.catalog.normalizeExactTitle(t)}
function base(t){var s=t||"";s=s.replace(/\b(?:episode|ep\.?)\s*\d+.*$/i,"");s=s.replace(/\b(?:part|cour|season)\s*\d+\b.*$/i,"");s=s.replace(/\bfinal part\b.*$/i,"");s=s.replace(/\bthe calamity\b.*$/i,"");return norm(s)}
function bleachSig(inp){
var s=((inp.title||"")+" "+(inp.fileName||"")).toLowerCase(),ep=n(inp.episode,0);
if(n(inp.anilistId,0)===BAL||n(inp.malId,0)===BMAL)return true;
if(!(/bleach|tybw|thousand.year blood war/.test(s)))return false;
if(/2026|calamity|final part|part\s*4/.test(s))return true;
return ep>=41&&ep<=50}
function resolveAnime(inp){
if(!inp||!BA.catalog)return null;
var al=n(inp.anilistId,0),mal=n(inp.malId,0);
if(mal===FMAL)return null;
try{
if(al===BAL||mal===BMAL||bleachSig(inp)){var b=BA.catalog.getAnimeByAnilistId(BAL);if(b)return b}
if(al){var a1=BA.catalog.getAnimeByAnilistId(al);if(a1)return a1}
var title=inp.title||inp.fileName||"";
if(title){
var nt=norm(title),hits=BA.catalog.searchCatalog(title)||[],j;
for(j=0;j<hits.length;j++)if(norm(hits[j].title)===nt)return hits[j];
var bt=base(title);
if(bt){var h2=BA.catalog.searchCatalog(bt)||[];for(j=0;j<h2.length;j++)if(base(h2[j].title)===bt)return h2[j]}
}
}catch(_){}
return null}
function getAssignments(){if(cache)return cache;cache=blank();merge(cache,g(AK));return cache}
function getLockedPoster(al){var v=getAssignments(),k=String(n(al,0));return v.posters[k]?v.posters[k].poster:""}
function setPosterAssignment(al,poster,title){
var k=String(n(al,0));if(!k||k==="0")return{ok:false};
var an=BA.catalog.getAnimeByAnilistId(n(al,0)),ti=String(title||(an&&an.title)||"");
var rec={anilistId:n(al,0),poster:poster||(an&&an.poster)||"",title:ti,updatedAt:Date.now(),driveFile:stamp(n(al,0),0,0,ti)};
if(!rec.poster)return{ok:false};
var v=getAssignments();v.posters[k]=rec;return done(v)}
function assignEpisode(al,si,ep,file){
var k=String(n(al,0));ep=n(ep,0);if(!k||k==="0"||!ep)return{ok:false};
var f=o(file)?file:{},s2=String(n(si,0)),v=getAssignments();
v.episodes[k]=v.episodes[k]||{};v.episodes[k][s2]=v.episodes[k][s2]||{};
v.episodes[k][s2][String(ep)]={driveFileId:f.driveFileId||"",fileName:f.fileName||"",title:f.title||"",updatedAt:Date.now(),driveFile:stamp(n(al,0),n(si,0),ep,f.title||"")};
return done(v)}
function countItems(){var v=getAssignments(),c=Object.keys(v.posters).length;Object.keys(v.episodes).forEach(function(a){Object.keys(v.episodes[a]).forEach(function(s){c+=Object.keys(v.episodes[a][s]).length})});return c}
function status(){try{return BR.getDriveStatus()}catch(_){return{connected:false}}}
function ak(k){return BA.catalog?BA.catalog.getAnimeByAnilistId(n(k,0)):null}
function B(c,a,v,l){return'<button class="cl-mini-btn'+c+'" data-'+a+'="'+v+'">'+l+'</button>'}
function row(poster,title,meta,btns){return'<div class="cl-item"><img class="cl-item-art" src="'+esc(poster)+'"><div class="cl-item-body"><div class="cl-item-title">'+esc(title)+'</div><div class="shell-card-copy">'+meta+'</div></div><div>'+btns+'</div></div>'}
function itemsHtml(){
var v=getAssignments(),rows=[];
Object.keys(v.posters).forEach(function(al){
var p=v.posters[al],an=ak(al);
rows.push(row(p.poster||(an&&an.poster)||"",p.title||(an&&an.title)||"","Locked",B("","cl-reassign",al,"Reassign")))});
Object.keys(v.episodes).forEach(function(al){Object.keys(v.episodes[al]).forEach(function(si){Object.keys(v.episodes[al][si]).forEach(function(ep){
var x=v.episodes[al][si][ep],an=ak(al),locked=v.posters[al]&&v.posters[al].poster;
rows.push(row(locked||(an&&an.poster)||"",(an&&an.title)||x.title||"","S"+(n(si,0)+1)+" · Ep "+ep+(x.fileName?" · "+esc(x.fileName):""),B(" is-pink","cl-play",al+"|"+si+"|"+ep,"Play")+B("","cl-rep",al+"|"+si+"|"+ep,"Reassign")))})})});
if(!rows.length)return'<div class="shell-card"><p class="shell-card-copy">No cloud episodes yet.</p><button class="btn-ghost" data-cl-action="reassign">Fix a poster</button></div>';
return rows.join("")}
function render(){
var mount=document.getElementById("cloudMount");if(!mount)return false;
var st=status(),q=quota||g(QK)||{limit:0,usage:0},connected=!!st.connected;
var p=BA.state.data.persisted;
var email=(st&&(st.accountEmail||st.email))||(p&&(p.accountEmail||p.email))||"";
var name=(st&&st.displayName)||"",photo=(st&&st.photoUrl)||"";
var limit=n(q.limit,0),usage=n(q.usage,0),pct=limit>0?Math.max(0,Math.min(100,Math.round(usage/limit*100))):0,ci=countItems();
var ab='<button class="btn-ghost" data-cl-action="sync">Sync now</button><button class="btn-ghost" data-cl-action="scan">Scanner</button>';
var h='<section class="ba-home-sec cl-wrap">'+BA.ui.sectionHead("BitAnime Cloud",{count:ci||""});
if(connected){
var initial=(name||email||"B").charAt(0).toUpperCase();
h+='<div class="shell-card"><div class="cl-account"><div class="cl-avatar">'+(photo?'<img src="'+esc(photo)+'">':esc(initial))+'<span class="cl-badge">'+BA.ui.icon("check")+'</span></div><div><div class="cl-email">'+esc(name?name+" · "+email:email)+'</div></div></div>';
h+='<div class="cl-bar"><div class="cl-bar-used" style="width:'+pct+'%"></div></div><p class="shell-card-copy">'+esc(fmt(usage))+' used of '+esc(fmt(limit))+(limit>0?' ('+pct+'%)':' — storage details pending')+'</p>';
h+='<button class="btn-pink" data-cl-action="upload">'+BA.ui.icon("plus")+'Upload Video</button>'+ab+'</div>';
}else{
h+='<div class="shell-card"><div class="cl-connect-icon">'+BA.ui.icon("cloud")+'</div><h3 class="shell-card-title">Connect BitAnime Cloud</h3><p class="shell-card-copy">Sign in to keep everything saved permanently.</p>'+(email?'<p class="shell-card-copy">Last account: '+esc(email)+'</p>':'')+'<button class="btn-pink" data-cl-action="connect">Connect Google Drive</button></div>';
h+='<button class="btn-ghost" data-cl-action="upload">Upload Video</button>'+ab;
}
h+=itemsHtml();
h+='</section>';
mount.innerHTML=h;
var bc=document.getElementById("badgeCloud");if(bc){bc.hidden=!ci;if(ci>0)bc.textContent=String(ci)}
return true}
function play(al,si,ep){
var v=getAssignments(),k=String(al),x=v.episodes[k]&&v.episodes[k][String(si)]?v.episodes[k][String(si)][String(ep)]:null;
var an=ak(k),title=(an&&an.title)||(x&&x.title)||"Cloud Episode";
if(x&&x.driveFileId){var t=nat();if(t&&typeof t.drivePlayEpisode==="function"&&t.drivePlayEpisode(x.driveFileId,title,0))return true}
if(an&&BA.detail&&typeof BA.detail.open==="function")return BA.detail.open(an.id,{episode:ep,seasonIdx:si});
cfg.showToast(NN+" to play");return false}
function act(a){
var t=nat();
if(a==="connect"){if(t&&typeof t.driveConnect==="function"&&t.driveConnect()){cfg.showToast("Opening Google sign-in");return}cfg.showToast(NN);return}
if(a==="upload"){if(t&&typeof t.drivePickAndUploadVideos==="function"&&t.drivePickAndUploadVideos(root())){cfg.showToast("Choose a video");return}cfg.showToast(NN);return}
if(a==="sync"){var ok=!!(t&&typeof t.driveSyncLibrary==="function"&&t.driveSyncLibrary(root()));mergeCloudAssignments();render();cfg.showToast(ok?"Cloud sync started":"Synced locally");return}
if(a==="scan"){cfg.showToast(NN);return}
if(a==="reassign"){openModal({});return}}
function mountClick(ev){
var t=ev.target&&ev.target.closest?ev.target.closest("[data-cl-action],[data-cl-play],[data-cl-reassign],[data-cl-rep]"):null;if(!t)return;
var a=t.getAttribute("data-cl-action");if(a){act(a);return}
var p=t.getAttribute("data-cl-play");if(p){var pp=p.split("|");play(pp[0],n(pp[1],0),n(pp[2],0));return}
var r=t.getAttribute("data-cl-reassign");if(r){openModal({anilistId:n(r,0)});return}
var q=t.getAttribute("data-cl-rep");if(q){var s=q.split("|");openModal({anilistId:n(s[0],0),seasonIdx:n(s[1],0),episode:n(s[2],0)});return}}
function modal(){
var m=document.getElementById("cloudReassignModal");if(m)return m;
m=document.createElement("div");m.id="cloudReassignModal";m.className="overlay-screen";m.hidden=true;
m.innerHTML='<div class="overlay-topbar"><h2 class="overlay-title">Move poster</h2><button id="cloudReassignCloseBtn" class="overlay-close-btn">&times;</button></div><div class="overlay-scroll" id="cloudReassignContent"></div>';
document.body.appendChild(m);
if(!bound){bound=true;
m.addEventListener("click",function(ev){var t=ev.target&&ev.target.closest?ev.target:null;if(!t)return;if(t.closest("#cloudReassignCloseBtn")){closeModal();return}var c=t.closest("[data-anime-id]");if(c)choose(c.getAttribute("data-anime-id"))});
m.addEventListener("input",function(ev){if(ev.target&&ev.target.id==="cloudReassignSearch")resResults(ev.target.value)})}
return m}
function openModal(c){
ctx=c||{};modal();
var label=ctx.episode?"Tap the correct poster to move it for good.":"Tap the correct poster.";
document.getElementById("cloudReassignContent").innerHTML='<div class="cl-wrap"><p class="shell-card-copy">'+esc(label)+'</p><input id="cloudReassignSearch" class="cl-search"><div id="cloudReassignResults"></div></div>';
resResults("");
BA.router.openOverlay("cloudReassignModal");
return true}
function closeModal(){return BA.router.closeOverlay("cloudReassignModal")}
function resResults(q){
var host=document.getElementById("cloudReassignResults");if(!host||!BA.catalog)return;
var list=[];
try{
if(String(q||"").trim())list=BA.catalog.searchCatalog(q).slice(0,12);
else{var b=BA.catalog.getAnimeByAnilistId(BAL);list=BA.catalog.getAllAnime().filter(function(a){return a.anilistId!==BAL}).slice(0,11);if(b)list.unshift(b)}
}catch(_){list=[]}
host.innerHTML='<div class="cl-results">'+list.map(function(a){return BA.ui.posterCard(a)}).join("")+'</div>'}
function choose(id){
var an=BA.catalog.getAnimeById(id);
if(!an)return false;
var c=ctx||{},nk=String(n(an.anilistId,0)),v=getAssignments(),ok=String(n(c.anilistId,0)),si=String(n(c.seasonIdx,0)),oe=c.episode&&v.episodes[ok]&&v.episodes[ok][si]?v.episodes[ok][si][String(n(c.episode,0))]:null;
if(ok&&ok!=="0"&&ok!==nk){if(oe)delete v.episodes[ok][si][String(n(c.episode,0))];if(!c.episode)delete v.posters[ok]}
if(c.episode)assignEpisode(an.anilistId,c.seasonIdx||0,c.episode,{driveFileId:oe?oe.driveFileId:"",fileName:oe?oe.fileName:"",title:an.title});
else setPosterAssignment(an.anilistId,an.poster,an.title);
closeModal();cfg.showToast("Poster moved — saved permanently");return true}
function init(){
if(inited)return true;
var mount=document.getElementById("cloudMount");if(!mount||!BA.ui)return false;
inited=true;
quota=g(QK);
BA.state.subscribe(function(_s,reason){if(reason==="tab:CLOUD")render();if(reason==="overlay-close:cloudReassignModal")ctx=null});
window.addEventListener("bitanime:drive-status",render);
window.addEventListener("bitanime:drive-storage-quota",function(ev){if(ev&&ev.detail){quota={limit:n(ev.detail.limit,0),usage:n(ev.detail.usage,0)};sv(QK,quota);render()}});
window.addEventListener("bitanime:drive-user-sync-restored",function(ev){if(ev&&ev.detail&&o(ev.detail)){var v=getAssignments();merge(v,ev.detail);done(v)}});
mount.addEventListener("click",mountClick);
var st=status(),t=nat();
if(st.connected&&t){if(typeof t.driveGetStorageQuota==="function")t.driveGetStorageQuota();if(typeof t.driveRestoreUserSync==="function")t.driveRestoreUserSync(root())}
render();return true}
migrateLegacyKeys();
BA.cloud={init:init,mergeCloudAssignments:mergeCloudAssignments,driveBackupUserSync:driveBackupUserSync,getAssignments:getAssignments,setPosterAssignment:setPosterAssignment,assignEpisode:assignEpisode,resolveAnime:resolveAnime,getLockedPoster:getLockedPoster,openReassignModal:openModal,closeReassignModal:closeModal,render:render,playCloudVideo:play,migrateLegacyKeys:migrateLegacyKeys};
})();
