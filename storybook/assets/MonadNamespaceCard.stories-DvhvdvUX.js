import{j as C,r as _}from"./iframe-DD14ad0h.js";import{M as B,u as I}from"./MonadNamespaceCard-BSPn7URF.js";import{r as K}from"./monad0-D7SSdH1j.js";import"./preload-helper-Dp1pzeXC.js";import"./monad.ai-Di-CttWK.js";import"./sha3-rHM0HypU.js";import"./QR.me-CWEqkqdz.js";import"./Avatar-DkYRxSMy.js";import"./Avatar-CrO315Qa.js";import"./createSvgIcon-B4FEKdOu.js";import"./useSlot-tZE7PZif.js";import"./resolveComponentProps-BcJb59xI.js";import"./useForkRef-CXwER53N.js";import"./Button-Dnwpd1GG.js";import"./Icon-BOf4VEoX.js";import"./Button-bFPzrf3D.js";import"./ButtonBase-Cohe7iuP.js";import"./TransitionGroupContext-DeLiYHnn.js";import"./CircularProgress-jy3-b_fh.js";import"./Paper-C5LMgRmu.js";import"./Paper-ERo-e4qi.js";import"./Tooltip-CYuf3nXb.js";import"./Tooltip-hEtjQjd7.js";import"./useControlled-CWBeI1OB.js";import"./Grow-C3BAs8xf.js";import"./useSlotProps-CJCq6u71.js";import"./QR-Da3lyG2e.js";import"./PixelWordmark-DpTQZkdW.js";const Me={title:"Pieces/Monad",component:B,parameters:{layout:"padded"}},r=[{name:"Haiku",port:4101,healthy:!0},{name:"Lisa",port:4102,healthy:!0}],t={args:{namespace:"suis-macbook-air.local",name:"Haiku",healthy:!0,apps:r,sleepingEntries:[{name:"Freddie"}],waking:{},restartStatus:"idle"}},s={args:{namespace:"suis-macbook-air.local",healthy:!1,apps:[],sleepingEntries:[],waking:{},restartStatus:"idle"}},n={args:{namespace:"suis-macbook-air.local",name:"Haiku",healthy:!0,apps:r,sleepingEntries:[{name:"Freddie"}],waking:{Freddie:!0},restartStatus:"restarting"}},o={args:{namespace:"suis-macbook-air.local",name:"Haiku",healthy:null,apps:r,sleepingEntries:[],waking:{},restartStatus:"idle"}},i={args:{namespace:"suis-macbook-air.local",name:"Haiku",healthy:!0,apps:r,sleepingEntries:[],waking:{},restartStatus:"error",restartError:"apps/restart-all failed: 502"}},l="http://localhost/apps/netget",U={monadId:"monad:abc",monadName:"Haiku",namespace:"netget.local",signature:"valid"},p={args:{namespace:"netget.local",name:"Haiku",healthy:!0,apps:r,detection:K({transport:l,answered:U,session:{transportOrigin:l,namespace:"ana.netget.local"}})}},c={args:{namespace:"netget.local",name:"Haiku",healthy:!0,apps:r,detection:K({transport:l,answered:U,session:null})}};function P(e){try{const a=new URL(e);return Number(a.port)||(a.protocol==="https:"?443:80)}catch{return 0}}function q(e){return e.lastUpdatedAt===null?null:e.monads.some(a=>a.healthy)}function z(e){return{name:e.name||e.id,port:P(e.endpoint),healthy:e.healthy}}function G(){const e=I({storage:null}),{rescan:a}=e;return _.useEffect(()=>a({mode:"normal",reason:"story:open"}),[a]),C.jsx(B,{namespace:"localhost",name:e.monads.map(u=>u.name||u.id).join(", ")||void 0,healthy:q(e),apps:e.monads.map(z),sleepingEntries:[],waking:{},restartStatus:"idle",meshDefaultOpen:!0})}const m={render:()=>C.jsx(G,{})};var d,g,h;t.parameters={...t.parameters,docs:{...(d=t.parameters)==null?void 0:d.docs,source:{originalSource:`{
  args: {
    namespace: 'suis-macbook-air.local',
    name: 'Haiku',
    healthy: true,
    apps,
    sleepingEntries: [{
      name: 'Freddie'
    }],
    waking: {},
    restartStatus: 'idle'
  }
}`,...(h=(g=t.parameters)==null?void 0:g.docs)==null?void 0:h.source}}};var k,y,f;s.parameters={...s.parameters,docs:{...(k=s.parameters)==null?void 0:k.docs,source:{originalSource:`{
  args: {
    namespace: 'suis-macbook-air.local',
    healthy: false,
    apps: [],
    sleepingEntries: [],
    waking: {},
    restartStatus: 'idle'
  }
}`,...(f=(y=s.parameters)==null?void 0:y.docs)==null?void 0:f.source}}};var S,E,M;n.parameters={...n.parameters,docs:{...(S=n.parameters)==null?void 0:S.docs,source:{originalSource:`{
  args: {
    namespace: 'suis-macbook-air.local',
    name: 'Haiku',
    healthy: true,
    apps,
    sleepingEntries: [{
      name: 'Freddie'
    }],
    waking: {
      'Freddie': true
    },
    restartStatus: 'restarting'
  }
}`,...(M=(E=n.parameters)==null?void 0:E.docs)==null?void 0:M.source}}};var w,H,b;o.parameters={...o.parameters,docs:{...(w=o.parameters)==null?void 0:w.docs,source:{originalSource:`{
  args: {
    namespace: 'suis-macbook-air.local',
    name: 'Haiku',
    healthy: null,
    apps,
    sleepingEntries: [],
    waking: {},
    restartStatus: 'idle'
  }
}`,...(b=(H=o.parameters)==null?void 0:H.docs)==null?void 0:b.source}}};var F,R,x;i.parameters={...i.parameters,docs:{...(F=i.parameters)==null?void 0:F.docs,source:{originalSource:`{
  args: {
    namespace: 'suis-macbook-air.local',
    name: 'Haiku',
    healthy: true,
    apps,
    sleepingEntries: [],
    waking: {},
    restartStatus: 'error',
    restartError: 'apps/restart-all failed: 502'
  }
}`,...(x=(R=i.parameters)==null?void 0:R.docs)==null?void 0:x.source}}};var N,L,T;p.parameters={...p.parameters,docs:{...(N=p.parameters)==null?void 0:N.docs,source:{originalSource:`{
  args: {
    namespace: 'netget.local',
    name: 'Haiku',
    healthy: true,
    apps,
    detection: readMonad0({
      transport: T,
      answered,
      session: {
        transportOrigin: T,
        namespace: 'ana.netget.local'
      }
    })
  }
}`,...(T=(L=p.parameters)==null?void 0:L.docs)==null?void 0:T.source}}};var j,O,v;c.parameters={...c.parameters,docs:{...(j=c.parameters)==null?void 0:j.docs,source:{originalSource:`{
  args: {
    namespace: 'netget.local',
    name: 'Haiku',
    healthy: true,
    apps,
    detection: readMonad0({
      transport: T,
      answered,
      session: null
    })
  }
}`,...(v=(O=c.parameters)==null?void 0:O.docs)==null?void 0:v.source}}};var D,Y,A;m.parameters={...m.parameters,docs:{...(D=m.parameters)==null?void 0:D.docs,source:{originalSource:`{
  render: () => <LocalhostMonads />
}`,...(A=(Y=m.parameters)==null?void 0:Y.docs)==null?void 0:A.source}}};const we=["Default","NoMonadsRegistered","RestartingMesh","Checking","RestartFailed","YourMonad0","AMonadNotKnownToBeYours","Localhost"];export{c as AMonadNotKnownToBeYours,o as Checking,t as Default,m as Localhost,s as NoMonadsRegistered,i as RestartFailed,n as RestartingMesh,p as YourMonad0,we as __namedExportsOrder,Me as default};
