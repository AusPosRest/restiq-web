import { describe, expect, it } from "vitest";
import { normalizeTaxRegistration, validateTaxRegistration } from "./tax-registration-state";

const IN = normalizeTaxRegistration({ country: "IN", registrationType: "gstin", registrationNumber: "27ABCDE1234F1Z5", gstRegistered: true, gstRatePercent: 5 });
const AU = normalizeTaxRegistration({ country: "AU", registrationType: "abn", registrationNumber: "51824753556", gstRegistered: true, gstRatePercent: 10 });

describe("validateTaxRegistration (#545)", () => {
  it("accepts a valid GSTIN, ignoring case and surrounding spaces", () => {
    expect(validateTaxRegistration(IN)).toEqual({});
    expect(validateTaxRegistration({ ...IN, registrationNumber: "  27abcde1234f1z5 " })).toEqual({});
  });

  it("rejects a GSTIN that isn't 15 letters and digits", () => {
    for (const bad of ["27ABCDE1234F1Z", "27ABCDE1234F1Z56", "27ABCDE-234F1Z5", "27ABCDE 1234F1Z"]) {
      expect(validateTaxRegistration({ ...IN, registrationNumber: bad }).registrationNumber).toBe("A GSTIN is 15 letters and numbers.");
    }
  });

  it("accepts an ABN of 11 digits, ignoring spaces", () => {
    expect(validateTaxRegistration(AU)).toEqual({});
    expect(validateTaxRegistration({ ...AU, registrationNumber: "51 824 753 556" })).toEqual({});
  });

  it("rejects an ABN that isn't 11 digits", () => {
    for (const bad of ["5182475355", "518247535567", "51824753X56"]) {
      expect(validateTaxRegistration({ ...AU, registrationNumber: bad }).registrationNumber).toBe("An ABN is 11 digits.");
    }
  });

  it("always requires the number", () => {
    expect(validateTaxRegistration({ ...IN, registrationNumber: "  " }).registrationNumber).toBe("GSTIN number is required.");
    expect(validateTaxRegistration({ ...AU, gstRegistered: false, registrationNumber: "" }).registrationNumber).toBe("ABN number is required.");
  });

  it("requires a GST rate from 0 to 100 when GST registered", () => {
    for (const ok of ["0", "12.5", "100"]) expect(validateTaxRegistration({ ...IN, gstRatePercent: ok }).gstRatePercent).toBeUndefined();
    expect(validateTaxRegistration({ ...IN, gstRatePercent: "" }).gstRatePercent).toBeUndefined();
    for (const bad of ["150", "-1", "abc"]) {
      expect(validateTaxRegistration({ ...IN, gstRatePercent: bad }).gstRatePercent).toBe("Enter a GST rate from 0 to 100.");
    }
  });

  it("checks nothing but the number being present when not GST registered", () => {
    expect(validateTaxRegistration({ ...AU, gstRegistered: false, registrationNumber: "123", gstRatePercent: "150" })).toEqual({});
  });
});
