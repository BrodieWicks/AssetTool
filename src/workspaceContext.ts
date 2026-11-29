import * as SecureStore from "expo-secure-store";
export interface WorkspaceContext {
  memberships: { organisation_id: string; role: string }[];
  organisationId: string;
}
export async function getWorkspaceContext(
  userId: string,
): Promise<WorkspaceContext | null> {
  const value = await SecureStore.getItemAsync(`workspace-${userId}`);
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
export async function setWorkspaceContext(
  userId: string,
  context: WorkspaceContext,
) {
  await SecureStore.setItemAsync(
    `workspace-${userId}`,
    JSON.stringify(context),
  );
}
