import { Schema } from "@antelopejs/interface-database";
import { GetModel } from "@antelopejs/interface-database-decorators";
import { User } from "@antelopejs/interface-dms/auth/db";
import { ConnectionSelectionModel } from "../db/models/connection_selections.model";

export const EXTERNAL = "erp";
export const IS_ERP = "is:erp";
export const IS_CUSTOMERS = "is:customers";
export const EXTERNAL_USER = Object.assign(new User(), {
  _id: "selected-database-external-user",
});
export const OWN_USER = Object.assign(new User(), {
  _id: "selected-database-own-user",
});

interface OwnCustomer {
  _id: string;
  name: string;
  city: string;
  vip: boolean;
}

/**
 * The own database's schema of the external one's id and table: what a cache
 * keyed by schema id alone would mix.
 */
export const ownErp = new Schema<{ customers: OwnCustomer }>(EXTERNAL, {
  customers: {
    fields: { _id: "string", name: "string", city: "string" },
    indexes: {},
  },
});

export const OWN_ROWS: OwnCustomer[] = [
  { _id: "o1", name: "Linus", city: "Helsinki", vip: true },
  { _id: "o2", name: "Margaret", city: "Boston", vip: false },
  { _id: "o3", name: "Barbara", city: "Boston", vip: false },
];

export const EXTERNAL_ROWS = [
  { _id: "c1", name: "Ada", segment: "retail" },
  { _id: "c2", name: "Grace", segment: "wholesale" },
];

/**
 * Fills the own database's `erp.customers` and makes the external user browse
 * the external `erp`, for the tests of the suite it is called in.
 */
export function withSelection(): void {
  before(async () => {
    const customers = ownErp.instance().table("customers");
    await customers.delete().run();
    await customers.insert(OWN_ROWS).run();
    await GetModel(ConnectionSelectionModel).select(
      EXTERNAL_USER._id,
      EXTERNAL,
    );
  });

  after(async () => {
    await ownErp.instance().table("customers").delete().run();
  });
}
