package com.sharefast.courier;

/** Navigation must follow a confirmed server response, never a tap or ambiguous network result. */
enum ClaimResult {
 CONFIRMED, CONFLICT, UNCERTAIN;
 static ClaimResult fromResponse(int status, boolean responseOk) {
  if(status==200 && responseOk)return CONFIRMED;
  if(status==409)return CONFLICT;
  return UNCERTAIN;
 }
}
