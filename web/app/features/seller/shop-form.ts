// The shop form's rules live in the shared package, so the phone app checks a shop exactly the way
// the website does.
export {
  DAYS,
  DEFAULT_CLOSE,
  DEFAULT_OPEN,
  hoursToApi,
  shopSchema,
  shopToValues,
  valuesToShopInput,
  type DayFormValues,
  type ShopFormValues,
} from "@ils/shared";
