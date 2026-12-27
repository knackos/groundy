import { getRequestConfig } from "next-intl/server";
import messages from "../../messages/de.json";

export default getRequestConfig(() => ({
  locale: "de",
  timeZone: "Europe/Berlin",
  messages,
}));
