package com.sharefast.courier;
public class ClaimResultTest {
 private static void check(int status,boolean ok,ClaimResult expected){
  ClaimResult actual=ClaimResult.fromResponse(status,ok);
  if(actual!=expected)throw new AssertionError(status+"/"+ok+": "+actual+" expected "+expected);
 }
 public static void main(String[] args){
  check(200,true,ClaimResult.CONFIRMED);check(200,false,ClaimResult.UNCERTAIN);
  check(409,false,ClaimResult.CONFLICT);check(401,false,ClaimResult.UNCERTAIN);
  check(500,true,ClaimResult.UNCERTAIN);check(0,false,ClaimResult.UNCERTAIN);
  System.out.println("ClaimResult cases passed");
 }
}
