import { ipAddress } from "@vercel/functions";
import { z } from "zod";
import { mapPoint } from "../../../../lib/passenger-contact.ts";
import { readBoundedJson } from "../../../../lib/server/http/json-body.ts";
import { errorProblemResponse, HttpProblem } from "../../../../lib/server/http/problem.ts";
import { requireSameHostMutation } from "../../../../lib/work-center.ts";

const querySchema = z.strictObject({ query: z.string().trim().min(3).max(140) });
const featuresSchema = z.object({ features: z.array(z.object({
  geometry: z.object({ coordinates: z.array(z.number()).min(2) }),
  properties: z.object({
    name: z.string().optional(), housenumber: z.string().optional(), street: z.string().optional(),
    district: z.string().optional(), city: z.string().optional(), state: z.string().optional(),
    countrycode: z.string().optional(),
  }),
})).max(20) });
const attempts = new Map<string, number>();
let resetAt = 0;
let active = 0;

export async function POST(request: Request) {
  try {
    requireSameHostMutation(request);
    const parsed = querySchema.safeParse(await readBoundedJson(request));
    if (!parsed.success) throw new HttpProblem({ status: 400, code: "ADDRESS_QUERY_INVALID" });
    const now = Date.now();
    if (now >= resetAt) {
      resetAt = now + 60_000;
      attempts.clear();
    }
    const key = ipAddress(request) || "local";
    const count = attempts.get(key) ?? 0;
    if (count >= 10 || active >= 4 || attempts.size >= 300) {
      throw new HttpProblem({ status: 429, code: "ADDRESS_SEARCH_BUSY" });
    }
    attempts.set(key, count + 1);
    active++;
    try {
      const params = new URLSearchParams({ q: parsed.data.query, limit: "6", countrycode: "VN" });
      const url = new URL("/api/", process.env.KUMHOGO_GEOCODER_ORIGIN || "https://photon.komoot.io");
      url.search = params.toString();
      const response = await fetch(url, {
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(5_000)]),
        cache: "no-store",
        headers: { accept: "application/json" },
      });
      if (!response.ok) throw new Error("Address provider response unavailable");
      const { features } = featuresSchema.parse(await response.json());
      const locations = features.flatMap(({ geometry, properties }) => {
        if (properties.countrycode?.toUpperCase() !== "VN") return [];
        const [lng, lat] = geometry.coordinates;
        const point = mapPoint(lat, lng);
        const street = [properties.housenumber, properties.street].filter(Boolean).join(" ");
        const label = [...new Set([properties.name, street, properties.district, properties.city, properties.state].filter(Boolean))]
          .join(", ").slice(0, 240);
        return point && label ? [{ ...point, label }] : [];
      });
      return Response.json({ locations }, { headers: { "cache-control": "no-store" } });
    } catch {
      throw new HttpProblem({ status: 503, code: "ADDRESS_SEARCH_UNAVAILABLE" });
    } finally {
      active--;
    }
  } catch (error) {
    return errorProblemResponse(error);
  }
}
