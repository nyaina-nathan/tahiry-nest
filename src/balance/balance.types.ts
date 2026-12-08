export type AccountBalance = {
  id_account: string;
  name: string;
  income: string;
  expense: string;
  balance: string;
};

/** The `Balance` response shape from `docs/api/api.yaml`. */
export type Balance = {
  income: string;
  expense: string;
  balance: string;
  accounts: AccountBalance[];
};
