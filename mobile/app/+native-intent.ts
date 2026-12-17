import { destination } from "../src/utils/links";

export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  return destination(path);
}
