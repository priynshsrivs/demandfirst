// What the closest services do, in one line each, with the page we took it from.
export interface Rival {
  name: string;
  starts: string;
  together: string;
  price: string;
  source?: { url: string; label: string };
}
export const RIVALS: Rival[] = [
  {
    name: "DemandFirst",
    starts: "A buyer, in plain words",
    together: "A language model groups messages that want the same thing",
    price: "Manufacturers bid down for the group",
  },
  {
    name: "Alibaba RFQ",
    starts: "A business posts a request for quotation",
    together: "One request, one buyer",
    price: "Verified sellers send quotations",
    source: { url: "https://seller.alibaba.com/rfq", label: "Alibaba seller site" },
  },
  {
    name: "IndiaMART",
    starts: "A buyer posts a requirement",
    together: "Each requirement is checked and shared with relevant sellers",
    price: "Sellers contact the buyer",
    source: { url: "https://help.indiamart.com/knowledge-base/buying-requirement", label: "IndiaMART help" },
  },
  {
    name: "Pinduoduo",
    starts: "A merchant lists a product",
    together: "Buyers invite friends and family into a shopping team",
    price: "Merchant’s team price, lower than buying alone",
    source: {
      url: "https://www.sec.gov/Archives/edgar/data/1737806/000104746918004833/a2235994zf-1.htm",
      label: "Form F-1, 2018",
    },
  },
  {
    name: "Kickstarter",
    starts: "A creator presents a project",
    together: "Backers pledge to that project, and are charged only if it succeeds",
    price: "Set by the creator",
    source: {
      url: "https://help.kickstarter.com/hc/en-us/articles/115005126094-When-is-my-card-charged",
      label: "Kickstarter help",
    },
  },
];
