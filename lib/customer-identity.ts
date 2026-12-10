import type { MapPoint } from "./passenger-contact.ts";

export type CustomerContactSource = "google" | "staff";

export type CustomerContact = {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  addressPoint?: MapPoint | null;
  source: CustomerContactSource;
};

export function isCustomerContactLocked(contact: { customerProfileId?: string; customerContactSource?: CustomerContactSource }) {
  return !!contact.customerProfileId || contact.customerContactSource === "google";
}
