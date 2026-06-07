/** Static demo cities (no geocoder). Coordinates are approximate. */
export interface DemoCity {
  readonly label: string;
  readonly stateCode: string;
  readonly lat: number;
  readonly lng: number;
}

export const DEMO_CITIES: readonly DemoCity[] = [
  { label: "Memphis, TN", stateCode: "TN", lat: 35.1495, lng: -90.049 },
  { label: "Nashville, TN", stateCode: "TN", lat: 36.1627, lng: -86.7816 },
  { label: "Little Rock, AR", stateCode: "AR", lat: 34.7465, lng: -92.2896 },
  { label: "St. Louis, MO", stateCode: "MO", lat: 38.627, lng: -90.1994 },
  { label: "Indianapolis, IN", stateCode: "IN", lat: 39.7684, lng: -86.1581 },
  { label: "Louisville, KY", stateCode: "KY", lat: 38.2527, lng: -85.7585 },
  { label: "Atlanta, GA", stateCode: "GA", lat: 33.749, lng: -84.388 },
  { label: "Baltimore, MD", stateCode: "MD", lat: 39.2904, lng: -76.6122 },
  { label: "Dallas, TX", stateCode: "TX", lat: 32.7767, lng: -96.797 },
  { label: "Birmingham, AL", stateCode: "AL", lat: 33.5186, lng: -86.8104 },
  { label: "Knoxville, TN", stateCode: "TN", lat: 35.9606, lng: -83.9207 },
  { label: "Columbus, OH", stateCode: "OH", lat: 39.9612, lng: -82.9988 },
];
