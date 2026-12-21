import test from "node:test"
import assert from 'node:assert/strict'
import {forecast,statement} from "./finance.js"
const ctx={
 props:[{property_id:1},{property_id:2}],
 leases:[{property_id:1,rent_amount:1500,start_date:'2026-09-01',end_date:'2027-01-31'}],
 payments:[
 {payment_type:'Rent',payment_date:'2027-01-01',paid_on:null,amount:1500},
 {payment_type:'Rent',payment_date:'2027-01-01',paid_on:'2026-12-01',amount:900},
 {payment_type:'Deposit',payment_date:'2027-01-01',paid_on:'2026-12-02',amount:700}],
 expenses:[{incurred:'2026-06-02',amount:1200},{incurred:'2026-05-31',amount:1200},{incurred:'2026-12-01',amount:500}]}
test('actuals count rent on receipt date and exclude deposits',()=>{
 assert.equal(statement(ctx,'2026-12').net,400)
})
test('year rollover, six full months, prepayments, vacancy and renewal',()=>{
 const rows=forecast(ctx,'2026-12',{renew:50,growth:10,cost:20,horizon:3})
 assert.equal(rows.length,3)
 assert.equal(rows[0].key,'2027-01')
 assert.equal(rows[0].signed,1500)
 assert.equal(rows[0].spent,240)
 assert.equal(rows[0].renewal,0)
 assert.equal(rows[1].net,585)
 assert.equal(forecast(ctx,'2026-12',{renew:0})[1].net,-200)
})
test('recorded move-outs do not generate renewal income',()=>{
 const leases=[{...ctx.leases[0],final_day:'2027-01-31'}]
 assert.equal(forecast({...ctx,leases},'2026-12',{renew:100})[1].renewal,0)
})
