export const VisaStatus = {
  VISA_FREE: "VISA_FREE",
  VISA_ON_ARRIVAL: "VISA_ON_ARRIVAL",
  E_VISA: "E_VISA",
  ETA: "ETA",
  VISA_REQUIRED: "VISA_REQUIRED",
  NO_ADMISSION: "NO_ADMISSION",
  UNKNOWN: "UNKNOWN",
} as const;

export type VisaStatus = (typeof VisaStatus)[keyof typeof VisaStatus];
