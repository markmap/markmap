const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["_astro/dist.BCdgrx0T.js","_astro/dist.B2PVM5C7.js","_astro/dist.DLvxDWRf.js","_astro/dist.BTvWvWjz.js","_astro/defineProperty.oY8qjxLG.js","_astro/dist.C3D9Kd81.js","_astro/rolldown-runtime.BLXQ4ufn.js","_astro/micromark-util-character.n10rLxuq.js","_astro/lib.Cthz3dva.js","_astro/micromark-factory-space.DA2gwBCF.js","_astro/dist.2QYap7_o.js","_astro/preload-helper.C6Vm2uMQ.js"])))=>i.map(i=>d[i]);
import{C as e,It as t,K as n,Lt as r,M,P,_,v}from"./create-subscriber.BwpXeRZX.js";import{t as c}from"./defineProperty.oY8qjxLG.js";import{n as l}from"./common.RP9ddNkD.js";import{n as S,t as d}from"./preload-helper.C6Vm2uMQ.js";import{n as f}from"./toast.CYpN_Vmk.js";import{E,N,P as s,a,g,h,n as y,r as b,t as x,u}from"./client.CCVPXjLG.js";import{n as C,t as w}from"./dist.ueZjk_gD.js";import{r as T}from"./dist.DLvxDWRf.js";import{n as p}from"./dist.2QYap7_o.js";var D=(()=>{try{return new CompressionStream(`deflate-raw`),!0}catch{return!1}})();async function O(e,t){let n=new Blob([e]).stream().pipeThrough(t);return new Uint8Array(await new Response(n).arrayBuffer())}async function k(e){return D?O(e,new CompressionStream(`deflate-raw`)):(await d(async()=>{let{deflateSync:e}=await import(`./browser.LKd4aHTC.js`);return{deflateSync:e}},[])).deflateSync(e)}async function A(e){return D?O(e,new DecompressionStream(`deflate-raw`)):(await d(async()=>{let{inflateSync:e}=await import(`./browser.LKd4aHTC.js`);return{inflateSync:e}},[])).inflateSync(e)}async function j(e){let t=await k(new TextEncoder().encode(e)),n=Array.from(t,e=>String.fromCharCode(e)).join(``);return btoa(n).replace(/\+/g,`-`).replace(/\//g,`_`).replace(/=+$/,``)}async function i(e){let t=atob(e.replace(/-/g,`+`).replace(/_/g,`/`)),n=Uint8Array.from(t,e=>e.charCodeAt(0));return new TextDecoder().decode(await A(n))}function m({fold:e,focus:t}){return[e?.length&&`fold=${e.join(`,`)}`,t&&`focus=${t}`].filter(Boolean).join(`&`)}async function o(e,t,n){let r=[`m=${await j(t)}`,m(n)].filter(Boolean).join(`&`);return`${window.location.origin}${e}#${r}`}var F=[`zoom-in`,`zoom-out`,`fit`,`expand-all`,`fold-level`];function I(e){let t=(e.get(`tools`)??``).split(`,`).filter(e=>F.includes(e)),n=e.get(`theme`);return{toolbar:e.get(`toolbar`)===`0`?!1:t.length?t:[...F],theme:n===`dark`||n===`light`?n:void 0}}var L=8e3;async function R(e,t,{toolbar:n=!0}={}){let r=(await o(n?`/full`:`/full?toolbar=0`,e,t)).replace(/&/g,`&amp;`);return{code:`<iframe src="${r}" title="Mind map" width="100%" height="480" style="border:0" loading="lazy" allowfullscreen></iframe>`,tooLong:r.length>L}}var z=class e{constructor(t,n){c(this,`type`,void 0),c(this,`data`,void 0),c(this,`desc`,void 0),this.type=t,this.data=n,this.desc=e.descriptions[t]||`Unknown`}asUrl(){switch(this.type){case`gist`:{let[e,t]=this.data.split(`:`);return`https://gist.githubusercontent.com/raw/${e}/${t||`markmap.md`}`}case`github`:{let[e,t]=this.data.split(`:`),[n,r]=e.split(`@`);return`https://raw.githubusercontent.com/${n}/${r||`main`}/${t||`README.md`}`}default:return this.data}}asData(){switch(this.type){case`gist`:case`github`:return`${this.type}:${this.data}`;default:return this.data}}async load(){let e=this.asUrl(),t=await fetch(e);return function(e){if(!e.ok)throw TypeError(`Failed to fetch, got response "${e.status} ${e.statusText}"`);return e}(t),t.text()}static parse(t){if(t instanceof e)return t;let n,r=``;for(let e of[`gist`,`github`])if(t.startsWith(`${e}:`)){n=e,r=t.slice(e.length+1);break}if(!n){let e=new URL(t);if(e.origin===`https://raw.githubusercontent.com`){let[,t,M,P,..._]=e.pathname.split(`/`);n=`github`,r=[`${t}/${M}`,P&&`@${P}`,_.length&&`:${_.join(`/`)}`].filter(Boolean).join(``)}else if(e.origin===`https://gist.githubusercontent.com`||e.origin===`https://gist.github.com`){let{pathname:t}=e,M,P;t.startsWith(`/raw/`)?([,,M,...P]=e.pathname.split(`/`),P[0]===`raw`&&P.shift()):[,,M,,...P]=e.pathname.split(`/`),n=`gist`,r=[M,P.length&&`${P.join(`/`)}`].filter(Boolean).join(`:`)}}return n||(n=`url`,r=t),new e(n,r)}};c(z,`descriptions`,{gist:`GitHub Gist`,github:`GitHub Raw`,url:`URL`});function B(e){return e.replace(/[<&]/g,e=>e===`<`?`&lt;`:`&amp;`)}function V(e){return z.parse(e).load()}function H(e){let t=function(e){let t=0;return async function(){t+=1;let n=t,r=new URLSearchParams(window.location.hash.slice(1)),M=function(e){return{fold:e.get(`fold`)?.split(`,`).filter(Boolean)??[],focus:e.get(`focus`)??void 0}}(r),P=r.get(`gist`),_=r.get(`d`),v=r.get(`m`);if(P&&!_)P.includes(`:`)||(P=`gist:${P}`),await Promise.resolve(),window.location.hash=`#?d=${P}`;else try{let r;v?r=await i(v):_&&(r=await V(_)),n===t&&e({...M,text:r})}catch(r){if(n!==t)return;e(M),f({title:v?`This link is damaged`:`Failed to fetch`,html:[`<div class="mt-1">${v?`Its Markdown could not be read.`:`Please check your network and resource.`}</div>`,_&&`<div class="mt-1 text-xs opacity-70">${B(_||`the link`)}</div>`].filter(Boolean).join(``)}),console.error(r)}}}(e);return window.addEventListener(`hashchange`,t),t(),{check:t,dispose:()=>window.removeEventListener(`hashchange`,t)}}var U=s(`<markmap-view></markmap-view>`,2);function W(c,d){r(d,!0);let f=()=>b(l,`$isDarkMode`,s),[s,D]=y(),O=x(d,`toolbar`,3,!1),k=x(d,`items`,3,p),A=x(d,`tools`,19,()=>[]),j=x(d,`class`,3,``),i=x(d,`label`,3,`Mind map`),m=P(void 0),o=P(!1),F,I=n(()=>({plugins:[...T,w],colorScheme:f()?`dark`:`light`,...d.options}));v(()=>{e(m)&&e(o)&&(e(m).options=e(I))}),v(()=>{e(m)&&e(o)&&d.markdown!=null&&(e(m).markdown=d.markdown)}),v(()=>{e(m)&&e(o)&&(e(m).toolbarItems=[...k(),...A()])}),E(()=>{F=S(()=>import(`./dist.BCdgrx0T.js`).then(()=>()=>{e(m)&&(e(m).parseOptions={plugins:[C]},e(m).options=e(I),M(o,!0),d.onReady?.(e(m)))}),__vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10,11]))});var L={getElement:function(){return e(m)},show:async function(t,{fold:n=[],focus:r}={}){if(await F,!e(m))return;e(m).markdown=t;let M=e(m).mm;M&&(n.length&&M.setFoldedIds(n,{animate:!1}),M.fit(),r?M.focusNode(r,{animate:!1,scale:1}):M.result?.pending?.then(()=>M.fit()))}},R=U();_(()=>u(R,`aria-label`,i())),u(R,`role`,`group`),_(()=>u(R,`theme`,d.theme)),_(()=>u(R,`layout`,d.layout)),_(()=>u(R,`renderer`,d.renderer)),_(()=>u(R,`toolbar`,O()||void 0)),a(R,e=>M(m,e),()=>e(m)),_(()=>h(R,1,g(j()))),N(c,R);var z=t(L);return D(),z}var G=`---
markmap:
  layout: two-sided
  wrapWidth: 240
---

# markmap

## Write Markdown

- Headings and lists become **branches**
- \`code\`, ~~strikes~~, ==highlights== and [links](https://markmap.js.org)
- [x] Task lists
- [ ] Images <img src="/favicon.png" width="20" height="20" alt="Logo">
- Math like $e^{i\\pi} + 1 = 0$

## Keep the details

- Other text becomes a note

  Click the dot beside this label. Paragraphs, tables and code stay out of the map until you need them.

  | Block | Shown in    |
  | ----- | ----------- |
  | Table | the popover |

  \`\`\`js
  const { root } = parse(markdown);
  Markmap.create(svg, root);
  \`\`\`

## Shape it

- Layouts
  - Tree
  - Two-sided
  - Org chart
- Themes
  - Classic
  - Cards
  - Minimal
- Set them in the frontmatter, or with the controls above

## Explore <!-- markmap: fold -->

- Click a circle to fold a branch
- Ctrl or Cmd + click to fold or unfold everything below it
- Double-click a node to jump to its Markdown
- Move the cursor to find it on the map

## Share

- Links carry the whole document
- Export as SVG, PNG or HTML
`;export{H as a,I as c,V as i,o as l,W as n,R as o,z as r,F as s,G as t,m as u};