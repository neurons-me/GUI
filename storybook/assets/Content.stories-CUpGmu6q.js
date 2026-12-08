import{j as n,B as d,T as h}from"./iframe-DD14ad0h.js";import{L as m}from"./Layout-CXig4Oi6.js";import"./preload-helper-Dp1pzeXC.js";import"./LeftSidebarContext-DNIStKYi.js";import"./TopBar-BoO6L_VQ.js";import"./Icon-BOf4VEoX.js";import"./Menu-C87kEHNi.js";import"./useSlot-tZE7PZif.js";import"./resolveComponentProps-BcJb59xI.js";import"./useForkRef-CXwER53N.js";import"./useSlotProps-CJCq6u71.js";import"./isHostComponent-DVu5iVWx.js";import"./Paper-ERo-e4qi.js";import"./Grow-C3BAs8xf.js";import"./TransitionGroupContext-DeLiYHnn.js";import"./mergeSlotProps-PgIA1fBx.js";import"./List-DG2uXTsM.js";import"./MenuItem-7cwAb4ab.js";import"./ButtonBase-Cohe7iuP.js";import"./listItemIconClasses-DC2CQR03.js";import"./listItemTextClasses-BZ4Uij56.js";import"./dividerClasses-BjfjFupH.js";import"./useGuiMediaQuery-CzyIzirS.js";import"./getThemeProps-CZ_vTthl.js";import"./useInsets-nZfDL6uJ.js";import"./Avatar-CrO315Qa.js";import"./createSvgIcon-B4FEKdOu.js";import"./AppBar-DnmaSnIA.js";import"./Toolbar-C85YnbLB.js";import"./Button-Dnwpd1GG.js";import"./Button-bFPzrf3D.js";import"./CircularProgress-jy3-b_fh.js";import"./Paper-C5LMgRmu.js";import"./Tooltip-CYuf3nXb.js";import"./Tooltip-hEtjQjd7.js";import"./useControlled-CWBeI1OB.js";import"./contentGutter-Sg806Uy1.js";import"./treeMetrics-SF1qFlo3.js";import"./Collapse-4r7CXj6p.js";import"./IconButton-zPUk8kvn.js";import"./Hero-De9r89oT.js";import"./Gauge-Csiy39d8.js";import"./IconButton-B4pNANuR.js";import"./Avatar-DkYRxSMy.js";import"./TextField-C1fyEByJ.js";import"./useFormControl-cwMlpP0z.js";import"./isMuiElement-IX-d_aAK.js";import"./Drawer-DDJw6WwF.js";import"./Divider-BM-QazOM.js";import"./Divider-CIfMe8n3.js";import"./Progress-D2F7X4SI.js";import"./ListItemIcon-BjPD37Wo.js";import"./ListItemText-jR9OkHuE.js";import"./guiNodeId-CLTd_DwE.js";import"./AppBar-B9tD3c4p.js";import"./StickyOptionsTop-Z7sP6vaN.js";const gt={title:"Getting Started/Layout/Content",component:m,parameters:{layout:"fullscreen",docs:{description:{component:`The **Content** area is the main space of the layout.

## What it does
- Shows the main page content.
- Adds padding automatically when bars are present.
- Keeps a shared page column centered on the window (maxWidth, minWidth and height come from \`GUI.window.layout.content\` in the document), so expanding a rail does not stretch the page edge-to-edge.
- Works with \`TopBar\`, \`LeftBar\`, \`RightBar\`, and \`Footer\`.

## What to pass
- Put your page UI inside \`<Layout>...</Layout>\`.
- Turn bars on by passing \`TopBar\`, \`LeftBar\`, \`RightBar\`, and \`Footer\` props.
- If you pass no bars, Content fills the page by itself.

## Basic shape
~~~tsx
<Layout>
  <YourPage />
</Layout>
~~~

## With bars
~~~tsx
<Layout
  TopBar={{ title: 'App' }}
  LeftBar={{ initialView: 'rail' }}
  RightBar={{ initialView: 'expanded' }}
  Footer={{ brandLabel: 'neurons.me' }}
>
  <YourPage />
</Layout>
~~~
`}}}},u=({text:o})=>n.jsx(d,{sx:{minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",bgcolor:"background.default",color:"text.primary"},children:n.jsx(h,{variant:"h4",children:o})}),c=o=>n.jsx(m,{...o,children:n.jsx(u,{text:"This is the Content area"})}),t={render:c,args:{}},e={render:c,args:{TopBar:{title:"Full Layout"},LeftBar:{initialView:"rail",elements:[{type:"link",props:{label:"Dashboard",icon:"dashboard"}},{type:"link",props:{label:"Analytics",icon:"bar_chart"}}],footerElements:[{type:"link",props:{label:"Settings",icon:"settings"}}]},RightBar:{initialView:"expanded",elements:[{type:"link",props:{label:"Activity",icon:"history"}},{type:"menu",props:{label:"Views",icon:"view_cozy",items:[{label:"Timeline",icon:"timeline"}]}}],footerElements:[{type:"action",props:{label:"Help",icon:"help"}}]},Footer:{brandLabel:"neurons.me",position:"static",leftElements:[{type:"link",props:{label:"Docs",href:"/docs"}}],rightElements:[{type:"link",props:{label:"GitHub",href:"https://github.com/neurons-me"}}]}}};var r,i,a;t.parameters={...t.parameters,docs:{...(r=t.parameters)==null?void 0:r.docs,source:{originalSource:`{
  render: Template,
  args: {}
}`,...(a=(i=t.parameters)==null?void 0:i.docs)==null?void 0:a.source}}};var p,s,l;e.parameters={...e.parameters,docs:{...(p=e.parameters)==null?void 0:p.docs,source:{originalSource:`{
  render: Template,
  args: {
    TopBar: {
      title: 'Full Layout'
    },
    LeftBar: {
      initialView: 'rail',
      elements: [{
        type: 'link',
        props: {
          label: 'Dashboard',
          icon: 'dashboard'
        }
      }, {
        type: 'link',
        props: {
          label: 'Analytics',
          icon: 'bar_chart'
        }
      }],
      footerElements: [{
        type: 'link',
        props: {
          label: 'Settings',
          icon: 'settings'
        }
      }]
    },
    RightBar: {
      initialView: 'expanded',
      elements: [{
        type: 'link',
        props: {
          label: 'Activity',
          icon: 'history'
        }
      }, {
        type: 'menu',
        props: {
          label: 'Views',
          icon: 'view_cozy',
          items: [{
            label: 'Timeline',
            icon: 'timeline'
          }]
        }
      }],
      footerElements: [{
        type: 'action',
        props: {
          label: 'Help',
          icon: 'help'
        }
      }]
    },
    Footer: {
      brandLabel: 'neurons.me',
      position: 'static',
      leftElements: [{
        type: 'link',
        props: {
          label: 'Docs',
          href: '/docs'
        }
      }],
      rightElements: [{
        type: 'link',
        props: {
          label: 'GitHub',
          href: 'https://github.com/neurons-me'
        }
      }]
    }
  }
}`,...(l=(s=e.parameters)==null?void 0:s.docs)==null?void 0:l.source}}};const ft=["NoBars","FullShell"];export{e as FullShell,t as NoBars,ft as __namedExportsOrder,gt as default};
