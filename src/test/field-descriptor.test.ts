import { strict as assert } from "node:assert";
import { toFieldDescriptor } from "../service/fieldDescriptor";

const untaggedCodec = {
  _A: undefined,
  _O: undefined,
  _I: undefined,
  name: "Untagged",
  is: () => true,
  encode: () => undefined,
  decode: () => ({ _tag: "Right" as const }),
};

describe("the field descriptors of a schema", () => {
  it("describes the string field types", () => {
    assert.deepEqual(toFieldDescriptor("number"), { kind: "number" });
    assert.deepEqual(toFieldDescriptor(["date"]), {
      kind: "array",
      element: { kind: "date" },
    });
    assert.deepEqual(toFieldDescriptor({ born: "date", tags: ["string"] }), {
      kind: "object",
      fields: {
        born: { kind: "date" },
        tags: { kind: "array", element: { kind: "string" } },
      },
    });
  });

  it("describes a codec without a tag by its name, never by its methods, wherever it stands", () => {
    const born = { ...untaggedCodec, name: "Date" };
    assert.deepEqual(toFieldDescriptor(untaggedCodec), { kind: "unknown" });
    assert.deepEqual(toFieldDescriptor(born), { kind: "date" });
    const person = { ...untaggedCodec, _tag: "InterfaceType", props: { born } };
    assert.deepEqual(toFieldDescriptor(person), {
      kind: "object",
      fields: { born: { kind: "date" } },
    });
  });
});
