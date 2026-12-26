import{$ as e,At as p,C as n,M,O,P,V,Y,_,ct as y,jt as k,mt as d,ot as f}from"./create-subscriber.DbBK-ujc.js";import{t}from"./toast.DFjq34rA.js";import{E,N,P as g,_ as m,a,b,l,n as x,r}from"./client.CINbXpSW.js";import{n as C,r as w}from"./common.CUA20Qzd.js";import{a as T,c,n as D,s,u}from"./sample.DuC8hIrH.js";var A=g(`<meta name="color-scheme"/>`),j=g(`<a class="corner-link" target="_blank" rel="noopener"><img src="/favicon.png" width="16" height="16" alt=""/> Open in markmap</a>`),S=g(`<main class="full"><!> <!></main> <!>`,1);function h(g,h){k(h,!0);let v=()=>r(C,`$isDarkMode`,F),[F,I]=x(),L=P(void 0),R=P(y({toolbar:[...s]})),z=P(!1),B=P(!0),o=P(`/full`),H=V(()=>n(z)?{label:`Open in markmap`,image:`/favicon.png`,onClick(){window.open(n(o),`_blank`,`noopener`)}}:{label:`markmap`,image:`/favicon.png`,onClick(){location.assign(`/`)}}),U=V(()=>v()?`Use light mode`:`Use dark mode`);async function W(){w(),await O(),n(L)?.getElement()?.shadowRoot?.querySelector(`button[aria-label="${n(U)}"]`)?.focus()}let G=V(()=>[{label:`Edit this map`,icon:`M3 13l1-3 7-7 2 2-7 7z`,onClick(){location.assign(`/editor`+window.location.hash)}},{label:n(U),icon:v()?`M10.7 8a2.7 2.7 0 1 1-5.4 0a2.7 2.7 0 0 1 5.4 0zM8 1.5V3M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1`:`M13.5 10A6 6 0 0 1 6 2.5a6 6 0 1 0 7.5 7.5z`,onClick:W}]);E(()=>{let e=new URLSearchParams(window.location.search);M(R,c(e),!0),M(z,window.self!==window.top),M(B,!n(z)&&!e.has(`tools`),!0),n(R).theme&&C.set(n(R).theme===`dark`);let{dispose:p}=T(({text:e,fold:p,focus:O})=>{M(o,window.location.origin+`/full`+window.location.hash),n(L)?.show(e??`---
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
`,{fold:p,focus:O})});return p});var K=S();m(`m29lsx`,e=>{var p=A();_(()=>l(p,`content`,v()?`dark`:`light`)),N(e,p)});var q=e(K),J=Y(q);{let e=V(()=>n(R).toolbar!==!1),p=V(()=>n(R).toolbar?[n(H),...n(R).toolbar]:[]),O=V(()=>n(B)?n(G):[]);a(D(J,{get toolbar(){return n(e)},get items(){return n(p)},get tools(){return n(O)},onReady:function(e){e.addEventListener(`fold`,e=>{let{detail:p}=e,n=new URLSearchParams(window.location.hash.replace(/^#\??/,``)),M=[...[`m`,`d`].filter(e=>n.has(e)).map(e=>`${e}=${n.get(e)}`),u({fold:[...p]})].filter(Boolean).join(`&`),{pathname:O,search:P}=window.location;history.replaceState(history.state,``,M?`#${M}`:O+P)})}}),e=>M(L,e,!0),()=>n(L))}var i=f(J,2),X=e=>{var p=j();_(()=>l(p,`href`,n(o))),N(e,p)};b(i,e=>{n(R).toolbar===!1&&e(X)}),d(q);var Z=f(q,2);t(Z,{}),N(g,K),p(),I()}export{h as default};