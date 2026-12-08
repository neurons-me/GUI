import{j as o,r as C,T as i}from"./iframe-DD14ad0h.js";import{C as n}from"./Collapse-4r7CXj6p.js";import"./Button-Dnwpd1GG.js";import"./Paper-C5LMgRmu.js";import"./Hero-De9r89oT.js";import"./Gauge-Csiy39d8.js";import"./ListItemIcon-BjPD37Wo.js";import"./ListItemText-jR9OkHuE.js";import"./Drawer-DDJw6WwF.js";import{S as h}from"./Stack-BuE9IKxU.js";import"./preload-helper-Dp1pzeXC.js";import"./Grow-C3BAs8xf.js";import"./useForkRef-CXwER53N.js";import"./TransitionGroupContext-DeLiYHnn.js";import"./Icon-BOf4VEoX.js";import"./Button-bFPzrf3D.js";import"./ButtonBase-Cohe7iuP.js";import"./CircularProgress-jy3-b_fh.js";import"./Paper-ERo-e4qi.js";import"./IconButton-B4pNANuR.js";import"./IconButton-zPUk8kvn.js";import"./Avatar-DkYRxSMy.js";import"./Avatar-CrO315Qa.js";import"./createSvgIcon-B4FEKdOu.js";import"./useSlot-tZE7PZif.js";import"./resolveComponentProps-BcJb59xI.js";import"./Tooltip-CYuf3nXb.js";import"./Tooltip-hEtjQjd7.js";import"./useControlled-CWBeI1OB.js";import"./useSlotProps-CJCq6u71.js";import"./TextField-C1fyEByJ.js";import"./useFormControl-cwMlpP0z.js";import"./isHostComponent-DVu5iVWx.js";import"./Menu-C87kEHNi.js";import"./mergeSlotProps-PgIA1fBx.js";import"./List-DG2uXTsM.js";import"./isMuiElement-IX-d_aAK.js";import"./Divider-BM-QazOM.js";import"./Divider-CIfMe8n3.js";import"./dividerClasses-BjfjFupH.js";import"./Progress-D2F7X4SI.js";import"./Toolbar-C85YnbLB.js";import"./listItemIconClasses-DC2CQR03.js";import"./listItemTextClasses-BZ4Uij56.js";import"./getThemeProps-CZ_vTthl.js";const po={title:"Molecules/Collapse",component:n,tags:["autodocs"],decorators:[e=>o.jsx("div",{style:{padding:16,minHeight:220},children:o.jsx(e,{})})],parameters:{docs:{description:{component:`
The **Collapse** atom is a thin wrapper around MUI's \`MuiCollapse\`, staying faithful to its API and polymorphism.

In **declarative** mode (resolver), it forwards MUI props as-is and supports granular styling via \`sx\` on the root.

---
## React usage
~~~jsx
const [open, setOpen] = React.useState(true);

<Collapse in={open}>
  <div style={{ padding: 12, border: '1px solid var(--mui-palette-divider)', borderRadius: 8 }}>
    Collapsible content
  </div>
</Collapse>
~~~

## Declarative JSON / Resolver
~~~json
{
  "type": "Collapse",
  "props": {
    "in": true,
    "orientation": "vertical",
    "sx": { "border": "1px dashed", "borderColor": "divider", "p": 1 }
  }
}
~~~
        `}},controls:{exclude:["component","children","as","timeout","easing"]}},argTypes:{in:{control:"boolean",description:"Show/Hide content"},orientation:{control:{type:"radio"},options:["vertical","horizontal"]},collapsedSize:{control:"text",description:"number or CSS size"},unmountOnExit:{control:"boolean"},mountOnEnter:{control:"boolean"},appear:{control:"boolean"},sx:{control:"object"}},args:{in:!0,orientation:"vertical",collapsedSize:0,unmountOnExit:!1,mountOnEnter:!1,appear:!1,sx:{},children:void 0}},a=({label:e="Collapsible content"})=>o.jsx("div",{style:{padding:12,border:"1px solid var(--mui-palette-divider)",borderRadius:8,background:"var(--mui-palette-background-paper)",width:200},children:e}),r={render:e=>o.jsx(n,{...e,children:o.jsx(a,{})})},t={render:()=>{const[e,u]=C.useState(!0);return o.jsxs(h,{spacing:2,children:[o.jsx(i,{variant:"h6",children:"Basic Collapse"}),o.jsx(n,{in:e,children:o.jsx(a,{label:"Basic Collapsible Content"})}),o.jsx("button",{onClick:()=>u(!e),children:"Toggle Collapse"}),o.jsx(i,{variant:"h6",children:"Horizontal Collapse"}),o.jsx(n,{orientation:"horizontal",in:e,children:o.jsx(a,{label:"Horizontal Collapsible Content"})})]})}};var p,s,l;r.parameters={...r.parameters,docs:{...(p=r.parameters)==null?void 0:p.docs,source:{originalSource:`{
  render: args => <Collapse {...args}><DemoBlock /></Collapse>
}`,...(l=(s=r.parameters)==null?void 0:s.docs)==null?void 0:l.source}}};var c,m,d;t.parameters={...t.parameters,docs:{...(c=t.parameters)==null?void 0:c.docs,source:{originalSource:`{
  render: () => {
    const [open, setOpen] = React.useState(true);
    return <Stack spacing={2}>
        <Typography variant="h6">Basic Collapse</Typography>
        <Collapse in={open}>
          <DemoBlock label="Basic Collapsible Content" />
        </Collapse>
        <button onClick={() => setOpen(!open)}>
          Toggle Collapse
        </button>

        <Typography variant="h6">Horizontal Collapse</Typography>
        <Collapse orientation="horizontal" in={open}>
          <DemoBlock label="Horizontal Collapsible Content" />
        </Collapse>
      </Stack>;
  }
}`,...(d=(m=t.parameters)==null?void 0:m.docs)==null?void 0:d.source}}};const so=["Playground","Variants"];export{r as Playground,t as Variants,so as __namedExportsOrder,po as default};
