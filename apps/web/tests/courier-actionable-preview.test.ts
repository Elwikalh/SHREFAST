import {expect,it} from "vitest";
import {actionablePreview} from "../lib/courier-actionable-preview";
const id="c5bda3ca-ec2c-4db6-9e51-158b0445820a";
it("whitelists public offer details and excludes customer fields",()=>{
 const offer={ref:"SX-1",merchantName:"Shop",pickupZone:"A",destinationZone:"B",feeEGP:20,customerPhone:"private",customerName:"private"};
 expect(actionablePreview(id,"account",offer)).toEqual({ack:id,account:"account",ref:"SX-1",merchant:"Shop",pickup:"A",destination:"B",fee:"20"});
});
it("does not generate actionable payloads for missing fields or invalid fee",()=>{
 const o={ref:"SX-1",merchantName:"Shop",pickupZone:"A",destinationZone:"B",feeEGP:20};
 expect(actionablePreview("bad","id",o)).toBeNull();expect(actionablePreview(id,"",o)).toBeNull();
 expect(actionablePreview(id,"id",{...o,feeEGP:NaN})).toBeNull();expect(actionablePreview(id,"id",{...o,destinationZone:""})).toBeNull();
});
