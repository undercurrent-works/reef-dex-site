import"./c-WXOGXADB.js";import"./c-ONBH4TWV.js";import"./c-ZIWQDUPG.js";import"./c-AFGKFHDQ.js";import"./c-JKKPAM4D.js";import"./c-T2HSE2CY.js";import"./c-HO6DRD6B.js";import{C as a,M as p,t as c,w as m}from"./c-NILZVD4G.js";import"./c-BLX4OB5V.js";import"./c-JIKRYRST.js";import"./c-RX3GK6RY.js";import"./c-PAF6TFFL.js";import"./c-RYWRV7NL.js";import"./c-ZGCDHELG.js";import"./c-JZN2YJD3.js";import"./c-2NN4MGXG.js";var w=c`
  :host > wui-flex:first-child {
    height: 500px;
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-width: none;
  }

  :host > wui-flex:first-child::-webkit-scrollbar {
    display: none;
  }
`;var u=function(o,e,i,r){var l=arguments.length,t=l<3?e:r===null?r=Object.getOwnPropertyDescriptor(e,i):r,n;if(typeof Reflect=="object"&&typeof Reflect.decorate=="function")t=Reflect.decorate(o,e,i,r);else for(var f=o.length-1;f>=0;f--)(n=o[f])&&(t=(l<3?n(t):l>3?n(e,i,t):n(e,i))||t);return l>3&&t&&Object.defineProperty(e,i,t),t},s=class extends a{render(){return m`
      <wui-flex flexDirection="column" .padding=${["0","3","3","3"]} gap="3">
        <w3m-activity-list page="activity"></w3m-activity-list>
      </wui-flex>
    `}};s.styles=w;s=u([p("w3m-transactions-view")],s);export{s as W3mTransactionsView};
