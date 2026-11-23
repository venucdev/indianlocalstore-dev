// TODO(T-1.4, T-5.11): sample data, replace with the address book API.
export interface SampleAddress {
  id: string;
  label: string;
  icon: string;
  recipient: string;
  line: string;
  phone: string;
}

export const sampleAddresses: SampleAddress[] = [
  {
    id: "home",
    label: "Home",
    icon: "home",
    recipient: "Lakshmi K",
    line: "Flat 302, Sunrise Apartments, 5th Block, Koramangala, Bengaluru 560095",
    phone: "+91 98765 43210",
  },
  {
    id: "work",
    label: "Work",
    icon: "work",
    recipient: "Lakshmi K",
    line: "2nd Floor, Embassy Tech Square, Outer Ring Road, Bengaluru 560103",
    phone: "+91 98765 43210",
  },
];
