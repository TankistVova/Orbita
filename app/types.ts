export interface Approach {designation:string;name:string;jd:number;date:string;distanceAU:number;distanceKm:number;distanceLD:number;velocity:number;h:number|null;diameter:number|null;estimated:boolean}
export interface Orbit {a:number;e:number;i:number;om:number;w:number;ma:number;n:number;epoch:number}
export interface Asteroid {name:string;designation:string;pha:boolean;orbitClass:string;orbit:Orbit;diameter:number|null;period:number}
export interface User {id:string;name:string;email:string}
