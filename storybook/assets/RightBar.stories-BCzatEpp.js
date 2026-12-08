import{j as g}from"./iframe-DD14ad0h.js";import{L as m}from"./Layout-CXig4Oi6.js";import"./preload-helper-Dp1pzeXC.js";import"./LeftSidebarContext-DNIStKYi.js";import"./TopBar-BoO6L_VQ.js";import"./Icon-BOf4VEoX.js";import"./Menu-C87kEHNi.js";import"./useSlot-tZE7PZif.js";import"./resolveComponentProps-BcJb59xI.js";import"./useForkRef-CXwER53N.js";import"./useSlotProps-CJCq6u71.js";import"./isHostComponent-DVu5iVWx.js";import"./Paper-ERo-e4qi.js";import"./Grow-C3BAs8xf.js";import"./TransitionGroupContext-DeLiYHnn.js";import"./mergeSlotProps-PgIA1fBx.js";import"./List-DG2uXTsM.js";import"./MenuItem-7cwAb4ab.js";import"./ButtonBase-Cohe7iuP.js";import"./listItemIconClasses-DC2CQR03.js";import"./listItemTextClasses-BZ4Uij56.js";import"./dividerClasses-BjfjFupH.js";import"./useGuiMediaQuery-CzyIzirS.js";import"./getThemeProps-CZ_vTthl.js";import"./useInsets-nZfDL6uJ.js";import"./Avatar-CrO315Qa.js";import"./createSvgIcon-B4FEKdOu.js";import"./AppBar-DnmaSnIA.js";import"./Toolbar-C85YnbLB.js";import"./Button-Dnwpd1GG.js";import"./Button-bFPzrf3D.js";import"./CircularProgress-jy3-b_fh.js";import"./Paper-C5LMgRmu.js";import"./Tooltip-CYuf3nXb.js";import"./Tooltip-hEtjQjd7.js";import"./useControlled-CWBeI1OB.js";import"./contentGutter-Sg806Uy1.js";import"./treeMetrics-SF1qFlo3.js";import"./Collapse-4r7CXj6p.js";import"./IconButton-zPUk8kvn.js";import"./Hero-De9r89oT.js";import"./Gauge-Csiy39d8.js";import"./IconButton-B4pNANuR.js";import"./Avatar-DkYRxSMy.js";import"./TextField-C1fyEByJ.js";import"./useFormControl-cwMlpP0z.js";import"./isMuiElement-IX-d_aAK.js";import"./Drawer-DDJw6WwF.js";import"./Divider-BM-QazOM.js";import"./Divider-CIfMe8n3.js";import"./Progress-D2F7X4SI.js";import"./ListItemIcon-BjPD37Wo.js";import"./ListItemText-jR9OkHuE.js";import"./guiNodeId-CLTd_DwE.js";import"./AppBar-B9tD3c4p.js";import"./StickyOptionsTop-Z7sP6vaN.js";const ui={title:"Getting Started/Layout/RightBar",component:m,tags:["autodocs"],parameters:{docs:{description:{component:`The **RightBar** is the right navigation bar.

## What it expects
- \`elements\`: main items shown in the sidebar.
- \`footerElements\`: optional items shown at the bottom.
- \`initialView\`: \`rail\` or \`expanded\`.
- \`header\`: optional title or icon shown at the top.

## Item types
- \`link\`: navigation item.
- \`menu\`: item with nested options.
- \`action\`: clickable action.

## Basic shape
~~~tsx
<RightBar
  initialView="rail"
  header={{ title: 'Inspector', icon: 'insights' }}
  elements={[
    { type: 'link', props: { label: 'Notifications', icon: 'notifications' } },
    {
      type: 'menu',
      props: {
        label: 'Views',
        icon: 'view_cozy',
        items: [
          { label: 'Timeline', icon: 'timeline' },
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
`}}}},l=c=>g.jsx(m,{...c}),i=l.bind({});i.args={RightBar:{initialView:"rail",header:{title:"Inspector",icon:"insights",iconColor:"var(--gui-primary)"},elements:[{type:"link",props:{label:"Notifications",icon:"notifications",iconColor:"var(--gui-warning)"}},{type:"link",props:{label:"Activity",icon:"history",iconColor:"var(--gui-secondary)"}},{type:"menu",props:{label:"Views",icon:"view_cozy",iconColor:"var(--gui-primary)",items:[{label:"Timeline",icon:"timeline",iconColor:"var(--gui-success)"},{label:"JSON",icon:"code",iconColor:"var(--gui-info)"}]}}],footerElements:[{type:"link",props:{label:"Settings",icon:"settings",iconColor:"var(--gui-primary)"}},{type:"action",props:{label:"Help",icon:"help",iconColor:"var(--gui-success)"}}]}};const t=l.bind({});var o;t.args={RightBar:{...(o=i.args)!=null&&o.RightBar&&typeof i.args.RightBar=="object"?i.args.RightBar:{},initialView:"expanded"}};var r,e,p;i.parameters={...i.parameters,docs:{...(r=i.parameters)==null?void 0:r.docs,source:{originalSource:"args => <Layout {...args} />",...(p=(e=i.parameters)==null?void 0:e.docs)==null?void 0:p.source}}};var a,s,n;t.parameters={...t.parameters,docs:{...(a=t.parameters)==null?void 0:a.docs,source:{originalSource:"args => <Layout {...args} />",...(n=(s=t.parameters)==null?void 0:s.docs)==null?void 0:n.source}}};const yi=["RailView","ExpandedView"];export{t as ExpandedView,i as RailView,yi as __namedExportsOrder,ui as default};
