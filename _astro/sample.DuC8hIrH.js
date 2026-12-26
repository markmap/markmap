const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["_astro/dist.VUZ0VDWM.js","_astro/dist.2-XOg77o.js","_astro/dist.h8loQfbi.js","_astro/dist.BTvWvWjz.js","_astro/dist.BwUBzPBQ.js","_astro/rolldown-runtime.BLXQ4ufn.js","_astro/micromark-util-character.n10rLxuq.js","_astro/lib.Cthz3dva.js","_astro/micromark-factory-space.DA2gwBCF.js","_astro/dist.2QYap7_o.js","_astro/preload-helper.C6Vm2uMQ.js"])))=>i.map(i=>d[i]);
import{At as e,C as t,M as n,P as r,V,_,jt as o,v}from"./create-subscriber.DbBK-ujc.js";import{n as c}from"./common.CUA20Qzd.js";import{n as l,t as x}from"./preload-helper.C6Vm2uMQ.js";import{n as d}from"./toast.DFjq34rA.js";import{E,N,P,a,g,h,n as s,r as y,t as b,u}from"./client.CINbXpSW.js";import{n as S,t as C}from"./dist.ueZjk_gD.js";import{r as w}from"./dist.h8loQfbi.js";import{n as T}from"./dist.2QYap7_o.js";var f=(()=>{try{return new CompressionStream(`deflate-raw`),!0}catch{return!1}})();async function D(e,t){let n=new Blob([e]).stream().pipeThrough(t);return new Uint8Array(await new Response(n).arrayBuffer())}async function O(e){return f?D(e,new CompressionStream(`deflate-raw`)):(await x(async()=>{let{deflateSync:e}=await import(`./browser.LKd4aHTC.js`);return{deflateSync:e}},[])).deflateSync(e)}async function k(e){return f?D(e,new DecompressionStream(`deflate-raw`)):(await x(async()=>{let{inflateSync:e}=await import(`./browser.LKd4aHTC.js`);return{inflateSync:e}},[])).inflateSync(e)}async function A(e){let t=await O(new TextEncoder().encode(e)),n=Array.from(t,e=>String.fromCharCode(e)).join(``);return btoa(n).replace(/\+/g,`-`).replace(/\//g,`_`).replace(/=+$/,``)}async function j(e){let t=atob(e.replace(/-/g,`+`).replace(/_/g,`/`)),n=Uint8Array.from(t,e=>e.charCodeAt(0));return new TextDecoder().decode(await k(n))}function M({fold:e,focus:t}){return[e?.length&&`fold=${e.join(`,`)}`,t&&`focus=${t}`].filter(Boolean).join(`&`)}async function p(e,t,n){let r=[`m=${await A(t)}`,M(n)].filter(Boolean).join(`&`);return`${window.location.origin}${e}#${r}`}var m=[`zoom-in`,`zoom-out`,`fit`,`expand-all`,`fold-level`];function F(e){let t=(e.get(`tools`)??``).split(`,`).filter(e=>m.includes(e)),n=e.get(`theme`);return{toolbar:e.get(`toolbar`)===`0`?!1:t.length?t:[...m],theme:n===`dark`||n===`light`?n:void 0}}var I=8e3;async function L(e,t,{toolbar:n=!0}={}){let r=(await p(n?`/full`:`/full?toolbar=0`,e,t)).replace(/&/g,`&amp;`);return{code:`<iframe src="${r}" title="Mind map" width="100%" height="480" style="border:0" loading="lazy" allowfullscreen></iframe>`,tooLong:r.length>I}}var R=class e{type;data;static descriptions={gist:`GitHub Gist`,github:`GitHub Raw`,url:`URL`};desc;constructor(t,n){this.type=t,this.data=n,this.desc=e.descriptions[t]||`Unknown`}asUrl(){switch(this.type){case`gist`:{let[e,t]=this.data.split(`:`);return`https://gist.githubusercontent.com/raw/${e}/${t||`markmap.md`}`}case`github`:{let[e,t]=this.data.split(`:`),[n,r]=e.split(`@`);return`https://raw.githubusercontent.com/${n}/${r||`main`}/${t||`README.md`}`}default:return this.data}}asData(){switch(this.type){case`gist`:case`github`:return`${this.type}:${this.data}`;default:return this.data}}async load(){let e=this.asUrl(),t=await fetch(e);return function(e){if(!e.ok)throw TypeError(`Failed to fetch, got response "${e.status} ${e.statusText}"`);return e}(t),t.text()}static parse(t){if(t instanceof e)return t;let n,r=``;for(let e of[`gist`,`github`])if(t.startsWith(`${e}:`)){n=e,r=t.slice(e.length+1);break}if(!n){let e=new URL(t);if(e.origin===`https://raw.githubusercontent.com`){let[,t,V,_,...o]=e.pathname.split(`/`);n=`github`,r=[`${t}/${V}`,_&&`@${_}`,o.length&&`:${o.join(`/`)}`].filter(Boolean).join(``)}else if(e.origin===`https://gist.githubusercontent.com`||e.origin===`https://gist.github.com`){let{pathname:t}=e,V,_;t.startsWith(`/raw/`)?([,,V,..._]=e.pathname.split(`/`),_[0]===`raw`&&_.shift()):[,,V,,..._]=e.pathname.split(`/`),n=`gist`,r=[V,_.length&&`${_.join(`/`)}`].filter(Boolean).join(`:`)}}return n||(n=`url`,r=t),new e(n,r)}};function z(e){return e.replace(/[<&]/g,e=>e===`<`?`&lt;`:`&amp;`)}function B(e){return R.parse(e).load()}function i(e){let t=function(e){let t=0;return async function(){t+=1;let n=t,r=new URLSearchParams(window.location.hash.slice(1)),V=function(e){return{fold:e.get(`fold`)?.split(`,`).filter(Boolean)??[],focus:e.get(`focus`)??void 0}}(r),_=r.get(`gist`),o=r.get(`d`),v=r.get(`m`);if(_&&!o)_.includes(`:`)||(_=`gist:${_}`),await Promise.resolve(),window.location.hash=`#?d=${_}`;else try{let r;v?r=await j(v):o&&(r=await B(o)),n===t&&e({...V,text:r})}catch(r){if(n!==t)return;e(V),d({title:v?`This link is damaged`:`Failed to fetch`,html:[`<div class="mt-1">${v?`Its Markdown could not be read.`:`Please check your network and resource.`}</div>`,o&&`<div class="mt-1 text-xs opacity-70">${z(o||`the link`)}</div>`].filter(Boolean).join(``)}),console.error(r)}}}(e);return window.addEventListener(`hashchange`,t),t(),{check:t,dispose:()=>window.removeEventListener(`hashchange`,t)}}var H=P(`<markmap-view></markmap-view>`,2);function U(x,d){o(d,!0);let P=()=>y(c,`$isDarkMode`,f),[f,D]=s(),O=b(d,`toolbar`,3,!1),k=b(d,`items`,3,T),A=b(d,`tools`,19,()=>[]),j=b(d,`class`,3,``),M=b(d,`label`,3,`Mind map`),p=r(void 0),m=r(!1),F,I=V(()=>({plugins:[...w,C],colorScheme:P()?`dark`:`light`,...d.options}));v(()=>{t(p)&&t(m)&&(t(p).options=t(I))}),v(()=>{t(p)&&t(m)&&d.markdown!=null&&(t(p).markdown=d.markdown)}),v(()=>{t(p)&&t(m)&&(t(p).toolbarItems=[...k(),...A()])}),E(()=>{F=l(()=>import(`./dist.VUZ0VDWM.js`).then(()=>()=>{t(p)&&(t(p).parseOptions={plugins:[S]},t(p).options=t(I),n(m,!0),d.onReady?.(t(p)))}),__vite__mapDeps([0,1,2,3,4,5,6,7,8,9,10]))});var L={getElement:function(){return t(p)},show:async function(e,{fold:n=[],focus:r}={}){if(await F,!t(p))return;t(p).markdown=e;let V=t(p).mm;V&&(n.length&&V.setFoldedIds(n,{animate:!1}),V.fit(),r?V.focusNode(r,{animate:!1,scale:1}):V.result?.pending?.then(()=>V.fit()))}},R=H();_(()=>u(R,`aria-label`,M())),u(R,`role`,`group`),_(()=>u(R,`theme`,d.theme)),_(()=>u(R,`layout`,d.layout)),_(()=>u(R,`renderer`,d.renderer)),_(()=>u(R,`toolbar`,O()||void 0)),a(R,e=>n(p,e),()=>t(p)),_(()=>h(R,1,g(j()))),N(x,R);var z=e(L);return D(),z}var W=`---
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
`;export{i as a,F as c,B as i,p as l,U as n,L as o,R as r,m as s,W as t,M as u};