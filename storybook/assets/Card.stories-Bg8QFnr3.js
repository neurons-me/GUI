import{j as r,T as a}from"./iframe-DD14ad0h.js";import{C as o}from"./Card-B020Eqo0.js";import"./Button-Dnwpd1GG.js";import"./Paper-C5LMgRmu.js";import"./Hero-De9r89oT.js";import"./Gauge-Csiy39d8.js";import"./ListItemIcon-BjPD37Wo.js";import"./ListItemText-jR9OkHuE.js";import"./Drawer-DDJw6WwF.js";import{S as p}from"./Stack-BuE9IKxU.js";import"./preload-helper-Dp1pzeXC.js";import"./Paper-ERo-e4qi.js";import"./Icon-BOf4VEoX.js";import"./Button-bFPzrf3D.js";import"./ButtonBase-Cohe7iuP.js";import"./TransitionGroupContext-DeLiYHnn.js";import"./useForkRef-CXwER53N.js";import"./CircularProgress-jy3-b_fh.js";import"./IconButton-B4pNANuR.js";import"./IconButton-zPUk8kvn.js";import"./Avatar-DkYRxSMy.js";import"./Avatar-CrO315Qa.js";import"./createSvgIcon-B4FEKdOu.js";import"./useSlot-tZE7PZif.js";import"./resolveComponentProps-BcJb59xI.js";import"./Tooltip-CYuf3nXb.js";import"./Tooltip-hEtjQjd7.js";import"./useControlled-CWBeI1OB.js";import"./Grow-C3BAs8xf.js";import"./useSlotProps-CJCq6u71.js";import"./TextField-C1fyEByJ.js";import"./useFormControl-cwMlpP0z.js";import"./isHostComponent-DVu5iVWx.js";import"./Menu-C87kEHNi.js";import"./mergeSlotProps-PgIA1fBx.js";import"./List-DG2uXTsM.js";import"./isMuiElement-IX-d_aAK.js";import"./Divider-BM-QazOM.js";import"./Divider-CIfMe8n3.js";import"./dividerClasses-BjfjFupH.js";import"./Progress-D2F7X4SI.js";import"./Toolbar-C85YnbLB.js";import"./listItemIconClasses-DC2CQR03.js";import"./listItemTextClasses-BZ4Uij56.js";import"./getThemeProps-CZ_vTthl.js";const $={title:"Atoms/Card",component:o,tags:["autodocs"],parameters:{layout:"centered",docs:{description:{component:`
The **Card** atom is a specialized surface for displaying content and actions about a single subject. It's a direct wrapper around MUI's \`Card\` component.

---
## Features
- Provides a clear container for grouped content.
- Supports an \`outlined\` variant for a bordered look.
- Can be visually lifted using the \`raised\` prop or by setting \`elevation\`.
- Fully themeable and stylable via the \`sx\` prop.

---
## Key Props
- \`variant?: 'elevation' | 'outlined'\`: The style of the card.
- \`raised?: boolean\`: If \`true\`, the card will have a higher elevation.
- \`elevation?: number\`: Controls the shadow depth.
- \`children\`: The content of the card, typically \`CardContent\`, \`CardActions\`, etc.
- \`sx?: object\`: For applying custom styles.

---
## Basic usage (React)
~~~tsx
import { Card, CardContent, Typography } from '@/gui/atoms';

<Card sx={{ minWidth: 275 }}>
  <CardContent>
    <Typography variant="h5">Card Title</Typography>
    <Typography variant="body2">
      Content inside the card.
    </Typography>
  </CardContent>
</Card>
~~~

---
## Declarative JSON / Config usage
The resolver can instantiate a Card from a JSON spec.

~~~json
{
  "type": "Card",
  "props": {
    "variant": "outlined",
    "children": {
      "type": "CardContent",
      "props": {
        "children": {
          "type": "Typography",
          "props": { "children": "Card content" }
        }
      }
    }
  }
}
~~~
`}}},argTypes:{variant:{control:{type:"select"},options:["elevation","outlined"]},raised:{control:{type:"boolean"}},elevation:{control:{type:"range",min:0,max:24,step:1}}}},t={render:()=>r.jsxs(p,{spacing:4,sx:{padding:4,width:"50vw",minWidth:300},children:[r.jsxs(o,{sx:{p:2},children:[r.jsx(a,{variant:"h6",children:"Basic Card"}),r.jsx(a,{variant:"body2",children:"Default elevation."})]}),r.jsxs(o,{variant:"outlined",sx:{p:2},children:[r.jsx(a,{variant:"h6",children:"Outlined Card"}),r.jsx(a,{variant:"body2",children:"Uses a border instead of shadow."})]}),r.jsxs(o,{raised:!0,sx:{p:2},children:[r.jsx(a,{variant:"h6",children:"Raised Card"}),r.jsx(a,{variant:"body2",children:"Uses the `raised` prop for higher elevation."})]})]})};var e,i,n;t.parameters={...t.parameters,docs:{...(e=t.parameters)==null?void 0:e.docs,source:{originalSource:`{
  render: () => <Stack spacing={4} sx={{
    padding: 4,
    width: '50vw',
    minWidth: 300
  }}>
      <Card sx={{
      p: 2
    }}>
        <Typography variant="h6">Basic Card</Typography>
        <Typography variant="body2">Default elevation.</Typography>
      </Card>
      <Card variant="outlined" sx={{
      p: 2
    }}>
        <Typography variant="h6">Outlined Card</Typography>
        <Typography variant="body2">Uses a border instead of shadow.</Typography>
      </Card>
      <Card raised sx={{
      p: 2
    }}>
        <Typography variant="h6">Raised Card</Typography>
        <Typography variant="body2">Uses the \`raised\` prop for higher elevation.</Typography>
      </Card>
    </Stack>
}`,...(n=(i=t.parameters)==null?void 0:i.docs)==null?void 0:n.source}}};const rr=["Variants"];export{t as Variants,rr as __namedExportsOrder,$ as default};
