import "@/app/globals.css";
import React from "react";
import {createRoot} from "react-dom/client";
import {notifyLocaleChange} from "@/lib/i18n/locale";
import {PremiumBoosts} from "@/components/dashboard/premium-boosts";
import {PremiumBoostsAdmin} from "@/components/dashboard/premium-boosts-admin";
import {PremiumBoostOffers} from "@/components/premium-boost-offers";
import fixtures from "./premium-boost-offers.json";
const state:any={enabled:false,orders:[],consent:null};
const catalog=()=>structuredClone(document.documentElement.lang==="de"?fixtures.de:fixtures.en);
const refresh=()=>window.dispatchEvent(new Event("boost-fixture"));
(window as any).boostTest={state,seedTwo(){state.enabled=true;state.orders=[{id:"b".repeat(32),user_id:"100",plan:"two",boosts:2,months:5,status:"awaiting_manual",created_at:Math.floor(Date.now()/1000),observed_since:Math.floor(Date.now()/1000)-2*86400}];refresh();},due(){state.orders[0].status="manual_review";state.orders[0].hold_until=Math.floor(Date.now()/1000)-1;refresh();}};
export const api:any={
 async getBoostPremium(){return {...catalog(),enabled:state.enabled,orders:structuredClone(state.orders)};},
 async createBoostPremium(plan:string,language:string,consent:any){if(!state.enabled)throw Error("Disabled");state.consent=consent;const entry={...catalog().plans.find(p=>p.id===plan),id:"a".repeat(32),user_id:"100",plan,status:"awaiting_boost",created_at:Math.floor(Date.now()/1000)};state.orders=[entry];return {order:entry,support_invite:"#discord-boost"};},
 async checkBoostPremium(){return api.getBoostPremium();},
 async boostPremiumConfirmation(id:string){return {...state.orders.find((o:any)=>o.id===id),acceptance:state.consent,terms:catalog().terms};},
 async withdrawBoostPremium(id:string){state.orders.find((o:any)=>o.id===id).status="withdrawn";return {withdrawal:{received_at:Math.floor(Date.now()/1000)},receipt:"fixture"};},
 async adminBoostPremium(){return {orders:structuredClone(state.orders),launch:{enabled:state.enabled},can_activate:true};},
 async configureBoostPremium(data:any){state.enabled=data.enabled;return {};},
 async decideBoostPremium(id:string,data:any){const row=state.orders.find((o:any)=>o.id===id);state.decision=data;if(data.action==="approve"){row.status="active";row.hold_until=Math.floor(Date.now()/1000)+28*86400;row.premium_expires_at=Math.floor(Date.now()/1000)+150*86400;}else if(data.action==="qualify")row.status="qualified";else row.status="revoked";return {order:row};},
};
export default function Link({href,children,...props}:any){return <a href={href} {...props}>{children}</a>;}
function App(){const[key,setKey]=React.useState(0);React.useEffect(()=>{const listener=()=>setKey(k=>k+1);window.addEventListener("boost-fixture",listener);return()=>window.removeEventListener("boost-fixture",listener);},[]);return <main key={key} className="mx-auto max-w-6xl space-y-6 p-5"><button data-language="en" onClick={()=>{document.documentElement.lang="en";notifyLocaleChange();setKey(k=>k+1);}}>English</button><button data-language="de" onClick={()=>{document.documentElement.lang="de";notifyLocaleChange();setKey(k=>k+1);}}>Deutsch</button><PremiumBoostOffers/><PremiumBoosts/><PremiumBoostsAdmin/></main>;}
createRoot(document.getElementById("root")!).render(<App/>);
