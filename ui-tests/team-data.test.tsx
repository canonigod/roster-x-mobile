import { updateRoster } from "../src/lib/data";
const mockSingle = jest.fn();
const mockQuery = {update: jest.fn(), eq: jest.fn(), select: jest.fn(), single: mockSingle};
jest.mock("../src/lib/supabase", () => ({supabase: {from: jest.fn(() => mockQuery)}}));
beforeEach(() => {
  mockQuery.update.mockReturnValue(mockQuery); mockQuery.eq.mockReturnValue(mockQuery); mockQuery.select.mockReturnValue(mockQuery);
  mockSingle.mockResolvedValue({data: {id: "team", name: "CPF", logo_path: "kept.jpg"}, error: null});
});
test("team update trims input, deduplicates owners, and scopes the update to its owner", async () => {
  const result = await updateRoster("team", "owner", {name: " CPF ", location: " Pitch ", description: " Sunday ", owner_emails: [" ME@example.com ", "me@example.com"]});
  expect(mockQuery.update).toHaveBeenCalledWith({name: "CPF", location: "Pitch", description: "Sunday", owner_emails: ["me@example.com"]});
  expect(mockQuery.eq).toHaveBeenCalledWith("id", "team");
  expect(mockQuery.eq).toHaveBeenCalledWith("owner_id", "owner");
  expect(result.logo_path).toBe("kept.jpg");
});
test("team update surfaces database failures and rejects invalid owners before writing", async () => {
  await expect(updateRoster("team", "owner", {name: "CPF", location: "", description: "", owner_emails: ["bad"]})).rejects.toThrow("valid owner emails");
  expect(mockQuery.update).not.toHaveBeenCalled();
  mockSingle.mockResolvedValue({data: null, error: {message: "Permission denied"}});
  await expect(updateRoster("team", "owner", {name: "CPF", location: "", description: "", owner_emails: ["owner@example.com"]})).rejects.toThrow("Permission denied");
});
