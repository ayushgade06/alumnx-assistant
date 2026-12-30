import { describe, expect, it } from "vitest";
import { readResume } from "@/lib/resume/read";
import { maskContacts, redact } from "@/lib/resume/redact";

const resume = `Asha Verma
AI Engineer | asha.verma+jobs@example.com | +91 98765 43210
linkedin.com/in/ashaverma  https://github.com/ashav
Address: Flat 12, Lake View Apartments, MG Road, Hyderabad, Telangana 500084
Date of birth: 01/02/2001
Experience
Python Developer, Acme (2019 - 2022, 2020 - 2023). Built Node.js and ASP.NET services.
Asha Verma led a team of 5.`;

describe("cleaning a resume", () => {
  const clean = redact(resume);
  it("removes the name, email, phone, links, birth date and street", () => {
    expect(clean).not.toMatch(/asha|verma|example\.com|98765|linkedin|github|Flat|MG Road|500084|2001/i);
  });
  it("keeps what matching needs", () => {
    expect(clean).toMatch(/Hyderabad, Telangana/);
    expect(clean).toMatch(/Python Developer, Acme \(2019 - 2022, 2020 - 2023\)/);
    expect(clean).toMatch(/Node\.js and ASP\.NET/);
  });
  it.each(["9876543210", "+91-9876543210", "+91 98765 43210", "098765 43210", "(040) 2345 6789", "91 9876 543 210"])(
    "removes the phone number %s", (phone) => expect(redact(`Python Engineer\nCall ${phone} now`)).toBe("Python Engineer\nCall now"));
  it("does not take a job title for a name", () => expect(redact("Senior Software Engineer\nPython")).toMatch(/^Senior Software Engineer/));
});

describe("reading a file", () => {
  const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(300).fill(65)]);
  it("refuses a file that only pretends to be a PDF or Word file", async () => {
    await expect(readResume(bytes(0x4d, 0x5a))).rejects.toThrow(/PDF or Word/);
    await expect(readResume(bytes(0x50, 0x4b, 0x03, 0x04))).rejects.toThrow(/PDF or Word/);
  });
  it("explains what to do with an old .doc file", async () => {
    await expect(readResume(bytes(0xd0, 0xcf, 0x11, 0xe0))).rejects.toThrow(/save it as \.docx/);
  });
  it("explains a damaged PDF and a file that is too large", async () => {
    await expect(readResume(bytes(0x25, 0x50, 0x44, 0x46))).rejects.toThrow(/could not open/);
    await expect(readResume(new Uint8Array(5 * 1024 * 1024))).rejects.toThrow(/4 MB/);
  });
});

it("hides contact details in dashboard chat text, but not prices, dates or the Alumnx address", () => {
  expect(maskContacts("I am a@b.co, +91 98765 43210")).toBe("I am [email hidden], [phone hidden]");
  const plain = "₹1,25,000 from 10 Jan 2027, support@alumnx.com";
  expect(maskContacts(plain)).toBe(plain);
});
