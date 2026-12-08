import{j as V}from"./iframe-DD14ad0h.js";import{L as _}from"./Layout-CXig4Oi6.js";import"./preload-helper-Dp1pzeXC.js";import"./LeftSidebarContext-DNIStKYi.js";import"./TopBar-BoO6L_VQ.js";import"./Icon-BOf4VEoX.js";import"./Menu-C87kEHNi.js";import"./useSlot-tZE7PZif.js";import"./resolveComponentProps-BcJb59xI.js";import"./useForkRef-CXwER53N.js";import"./useSlotProps-CJCq6u71.js";import"./isHostComponent-DVu5iVWx.js";import"./Paper-ERo-e4qi.js";import"./Grow-C3BAs8xf.js";import"./TransitionGroupContext-DeLiYHnn.js";import"./mergeSlotProps-PgIA1fBx.js";import"./List-DG2uXTsM.js";import"./MenuItem-7cwAb4ab.js";import"./ButtonBase-Cohe7iuP.js";import"./listItemIconClasses-DC2CQR03.js";import"./listItemTextClasses-BZ4Uij56.js";import"./dividerClasses-BjfjFupH.js";import"./useGuiMediaQuery-CzyIzirS.js";import"./getThemeProps-CZ_vTthl.js";import"./useInsets-nZfDL6uJ.js";import"./Avatar-CrO315Qa.js";import"./createSvgIcon-B4FEKdOu.js";import"./AppBar-DnmaSnIA.js";import"./Toolbar-C85YnbLB.js";import"./Button-Dnwpd1GG.js";import"./Button-bFPzrf3D.js";import"./CircularProgress-jy3-b_fh.js";import"./Paper-C5LMgRmu.js";import"./Tooltip-CYuf3nXb.js";import"./Tooltip-hEtjQjd7.js";import"./useControlled-CWBeI1OB.js";import"./contentGutter-Sg806Uy1.js";import"./treeMetrics-SF1qFlo3.js";import"./Collapse-4r7CXj6p.js";import"./IconButton-zPUk8kvn.js";import"./Hero-De9r89oT.js";import"./Gauge-Csiy39d8.js";import"./IconButton-B4pNANuR.js";import"./Avatar-DkYRxSMy.js";import"./TextField-C1fyEByJ.js";import"./useFormControl-cwMlpP0z.js";import"./isMuiElement-IX-d_aAK.js";import"./Drawer-DDJw6WwF.js";import"./Divider-BM-QazOM.js";import"./Divider-CIfMe8n3.js";import"./Progress-D2F7X4SI.js";import"./ListItemIcon-BjPD37Wo.js";import"./ListItemText-jR9OkHuE.js";import"./guiNodeId-CLTd_DwE.js";import"./AppBar-B9tD3c4p.js";import"./StickyOptionsTop-Z7sP6vaN.js";const{expect:e,userEvent:G,waitFor:u,within:g}=__STORYBOOK_MODULE_TEST__,Me={title:"Getting Started/Layout/LeftBar",component:_,tags:["autodocs"],parameters:{docs:{description:{component:`The **LeftBar** is the left navigation bar.

## What it expects
- \`elements\`: main items shown in the sidebar.
- \`footerElements\`: optional items shown at the bottom.
- \`initialView\`: \`rail\` or \`expanded\`.
- \`header\`: optional title or icon shown at the top.
- \`brand\`: the app's mark (a logo, a QR) leading the header. Wrap it in a link and it navigates; it never expands the bar.

## Item types
- \`link\`: navigation item.
- \`menu\`: item with nested options.
- \`action\`: clickable action.

## Basic shape
~~~tsx
<LeftBar
  initialView="rail"
  header={{ title: 'Workspace', icon: 'apps' }}
  elements={[
    { type: 'link', props: { label: 'Dashboard', icon: 'dashboard' } },
    {
      type: 'menu',
      props: {
        label: 'Projects',
        icon: 'folder',
        items: [
          { label: 'Project A', icon: 'work' },
        ],
      },
    },
  ]}
  footerElements={[
    { type: 'link', props: { label: 'Settings', icon: 'settings' } },
    { type: 'action', props: { label: 'Help', icon: 'help' } },
  ]}
/>
~~~

## Views
- \`rail\`: compact icon view.
- \`expanded\`: full view with labels.
`}}}},b=r=>V.jsx(_,{...r}),a=b.bind({});a.args={LeftBar:{initialView:"rail",header:{title:"Workspace",icon:"apps",iconColor:"var(--gui-primary)"},elements:[{type:"link",props:{label:"Dashboard",icon:"dashboard",iconColor:"var(--gui-primary)"}},{type:"link",props:{label:"Analytics",icon:"bar_chart",iconColor:"var(--gui-secondary)"}},{type:"menu",props:{label:"Projects",icon:"folder",iconColor:"var(--gui-warning)",items:[{label:"Project A",icon:"work",iconColor:"var(--gui-success)"},{label:"Project B",icon:"assignment",iconColor:"var(--gui-info)"}]}}],footerElements:[{type:"link",props:{label:"Settings",icon:"settings",iconColor:"var(--gui-primary)"}},{type:"action",props:{label:"Help",icon:"help",iconColor:"var(--gui-success)"}}]}};const c=b.bind({});var L;c.args={LeftBar:{...(L=a.args)!=null&&L.LeftBar&&typeof a.args.LeftBar=="object"?a.args.LeftBar:{},initialView:"expanded"}};let i=0;const p=b.bind({});var x;p.args={LeftBar:{...(x=a.args)!=null&&x.LeftBar&&typeof a.args.LeftBar=="object"?a.args.LeftBar:{},initialView:"rail",brand:V.jsx("a",{href:"/brand-home","aria-label":"Open the app home",onClick:r=>{r.preventDefault(),i+=1},style:{display:"flex",alignItems:"center",justifyContent:"center",width:"100%",color:"inherit",textDecoration:"none",fontWeight:700},children:"FT"})}};p.play=async({canvasElement:r})=>{const t=g(r),n=G.setup();i=0;const d=await t.findByRole("link",{name:"Open the app home"}),l=await t.findByRole("button",{name:"Expand sidebar"});e(d.contains(l)).toBe(!1);const D=r.querySelector("aside.LeftSidebar").getBoundingClientRect().right,B=l.getBoundingClientRect(),h=r.querySelector("aside.LeftSidebar header").getBoundingClientRect(),o=l.querySelector(".gui-edge-handle").getBoundingClientRect();e(o.width).toBeGreaterThanOrEqual(14),e(o.width).toBeLessThanOrEqual(15.2),e(o.height).toBeGreaterThan(o.width*2),e(o.height).toBeLessThan(h.height),e(B.height).toBeGreaterThanOrEqual(h.height-1),e(B.width).toBeLessThanOrEqual(o.width+2);const y=o.right-D;e(y/o.width).toBeGreaterThanOrEqual(.32),e(y/o.width).toBeLessThanOrEqual(.36);const f=l.querySelector(".gui-edge-handle .material-symbols-rounded").getBoundingClientRect(),s=m=>({x:(m.left+m.right)/2,y:(m.top+m.bottom)/2});e(Math.abs(s(o).y-s(h).y)).toBeLessThanOrEqual(.25),e(Math.abs(s(f).y-s(o).y)).toBeLessThanOrEqual(.25),e(Math.abs(s(f).x-s(o).x)).toBeLessThanOrEqual(.25);const w=document.createRange();w.selectNodeContents(d),e(o.left-w.getBoundingClientRect().right).toBeGreaterThanOrEqual(8),await n.click(d),e(i).toBe(1),e(t.queryByRole("button",{name:"Collapse sidebar"})).toBeNull(),e(t.getByRole("button",{name:"Expand sidebar"})).toHaveAttribute("aria-expanded","false"),await n.click(l),await u(()=>e(t.getByRole("button",{name:"Collapse sidebar"})).toHaveAttribute("aria-expanded","true")),e(i).toBe(1);const R=r.querySelector("aside.LeftSidebar header"),W=t.getByRole("button",{name:"Collapse sidebar"}).querySelector(".gui-edge-handle").getBoundingClientRect(),A=g(R).getByText("Workspace").getBoundingClientRect();e(A.right).toBeLessThanOrEqual(W.left),e(g(R).queryByText("apps")).toBeNull(),await n.click(t.getByRole("link",{name:"Open the app home"})),e(i).toBe(2),e(t.getByRole("button",{name:"Collapse sidebar"})).toBeInTheDocument(),t.getByRole("button",{name:"Collapse sidebar"}).focus(),await n.keyboard("{Enter}"),await u(()=>e(t.getByRole("button",{name:"Expand sidebar"})).toBeInTheDocument()),t.getByRole("button",{name:"Expand sidebar"}).focus(),await n.keyboard(" "),await u(()=>e(t.getByRole("button",{name:"Collapse sidebar"})).toBeInTheDocument()),e(i).toBe(2),t.getByRole("link",{name:"Open the app home"}).focus(),await n.keyboard("{Enter}"),e(i).toBe(3),e(t.getByRole("button",{name:"Collapse sidebar"})).toBeInTheDocument()};var C,T,k;a.parameters={...a.parameters,docs:{...(C=a.parameters)==null?void 0:C.docs,source:{originalSource:"args => <Layout {...args} />",...(k=(T=a.parameters)==null?void 0:T.docs)==null?void 0:k.source}}};var E,O,q;c.parameters={...c.parameters,docs:{...(E=c.parameters)==null?void 0:E.docs,source:{originalSource:"args => <Layout {...args} />",...(q=(O=c.parameters)==null?void 0:O.docs)==null?void 0:q.source}}};var v,S,j;p.parameters={...p.parameters,docs:{...(v=p.parameters)==null?void 0:v.docs,source:{originalSource:"args => <Layout {...args} />",...(j=(S=p.parameters)==null?void 0:S.docs)==null?void 0:j.source}}};const Ne=["RailView","ExpandedView","WithBrand"];export{c as ExpandedView,a as RailView,p as WithBrand,Ne as __namedExportsOrder,Me as default};
