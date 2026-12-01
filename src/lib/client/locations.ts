export interface CountryLocationData {
  country: string;
  states: Record<string, string[]>;
}

export const LOCATION_CATALOG: CountryLocationData[] = [
  {
    country: "India",
    states: {
      Gujarat: ["Ahmedabad", "Gandhinagar", "Surat", "Vadodara", "Rajkot", "GIFT City"],
      Maharashtra: ["Mumbai", "Pune", "Navi Mumbai", "Thane", "Nagpur"],
      Karnataka: ["Bengaluru", "Mysuru", "Mangaluru", "Hubballi"],
      Telangana: ["Hyderabad", "Warangal"],
      "Delhi NCR": ["New Delhi", "Gurugram", "Noida", "Greater Noida", "Faridabad"],
      "Tamil Nadu": ["Chennai", "Coimbatore", "Madurai"],
      "West Bengal": ["Kolkata"],
      Rajasthan: ["Jaipur", "Udaipur"],
      "Kerala": ["Kochi", "Thiruvananthapuram"],
      "Chandigarh / Punjab": ["Chandigarh", "Mohali"],
    },
  },
  {
    country: "United States",
    states: {
      California: ["San Francisco", "San Jose", "Los Angeles", "San Diego", "Palo Alto"],
      "New York": ["New York City", "Brooklyn", "Albany"],
      Texas: ["Austin", "Dallas", "Houston", "San Antonio"],
      Washington: ["Seattle", "Bellevue", "Redmond"],
      Massachusetts: ["Boston", "Cambridge"],
      Illinois: ["Chicago"],
      Colorado: ["Denver", "Boulder"],
    },
  },
  {
    country: "United Kingdom",
    states: {
      England: ["London", "Manchester", "Birmingham", "Bristol", "Cambridge", "Leeds"],
      Scotland: ["Edinburgh", "Glasgow"],
    },
  },
  {
    country: "Canada",
    states: {
      Ontario: ["Toronto", "Ottawa", "Waterloo", "Mississauga"],
      "British Columbia": ["Vancouver", "Victoria"],
      Quebec: ["Montreal"],
      Alberta: ["Calgary", "Edmonton"],
    },
  },
  {
    country: "Germany",
    states: {
      Berlin: ["Berlin"],
      Bavaria: ["Munich", "Nuremberg"],
      "North Rhine-Westphalia": ["Cologne", "Düsseldorf"],
      "Baden-Württemberg": ["Stuttgart", "Karlsruhe"],
      Hesse: ["Frankfurt"],
    },
  },
  {
    country: "United Arab Emirates",
    states: {
      Dubai: ["Dubai"],
      "Abu Dhabi": ["Abu Dhabi"],
      Sharjah: ["Sharjah"],
    },
  },
  {
    country: "Singapore",
    states: {
      Singapore: ["Singapore"],
    },
  },
  {
    country: "Australia",
    states: {
      "New South Wales": ["Sydney"],
      Victoria: ["Melbourne"],
      Queensland: ["Brisbane"],
    },
  },
];

export function getCountries(): string[] {
  return LOCATION_CATALOG.map((c) => c.country);
}

export function getStatesForCountry(country: string): string[] {
  const found = LOCATION_CATALOG.find(
    (c) => c.country.toLowerCase() === country.toLowerCase()
  );
  return found ? Object.keys(found.states) : [];
}

export function getCitiesForState(country: string, state: string): string[] {
  const found = LOCATION_CATALOG.find(
    (c) => c.country.toLowerCase() === country.toLowerCase()
  );
  if (!found) return [];
  if (state && found.states[state]) return found.states[state];
  return Object.values(found.states).flat();
}
