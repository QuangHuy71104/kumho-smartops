import { z } from "zod";
import { customerEmailInput, customerNameInput, customerPhoneInput } from "./passenger-booking-input.ts";

export const operationsContactInput = z.strictObject({ name: customerNameInput, phone: customerPhoneInput, email: customerEmailInput });
