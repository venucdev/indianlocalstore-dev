import {
  imageProblem,
  type UploadedImage,
  type UploadPurpose,
  type UploadTicket,
} from "@ils/shared";
import * as ImagePicker from "expo-image-picker";
import { Platform } from "react-native";

import { api } from "~/lib/api-client";

/** The photo can't be uploaded. The message is safe to show the shop owner as it is. */
export class UploadError extends Error {}

export interface ChosenPhoto {
  uri: string;
  name: string;
  type: string;
  size: number;
}

/**
 * Let the owner pick a photo from the gallery or take one with the camera. Returns null if they
 * back out, and throws an UploadError when permission is refused.
 */
export async function choosePhoto(source: "gallery" | "camera"): Promise<ChosenPhoto | null> {
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted)
      throw new UploadError("Allow camera access in Settings to take photos.");
  }
  // The gallery needs no permission to browse: the system picker hands over only what is chosen.

  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    // Phone photos are large; this keeps them well under the limit and quick on slow connections.
    quality: 0.7,
  };
  const result =
    source === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return null;

  const asset = result.assets[0];
  return {
    uri: asset.uri,
    name: asset.fileName ?? "photo.jpg",
    type: asset.mimeType ?? "image/jpeg",
    size: asset.fileSize ?? 0,
  };
}

/**
 * Upload a chosen photo. The server hands out a signed ticket, then the phone sends the photo
 * straight to Cloudinary. Returns the id to save on the shop.
 */
export async function uploadPhoto(photo: ChosenPhoto, purpose: UploadPurpose): Promise<string> {
  const problem = imageProblem(photo);
  if (problem) throw new UploadError(problem);

  const ticket = await api<UploadTicket>("/media/sign/", { method: "POST", body: { purpose } });

  const form = new FormData();
  for (const [name, value] of Object.entries(ticket.fields)) form.append(name, value);
  if (Platform.OS === "web") {
    form.append("file", await (await fetch(photo.uri)).blob(), photo.name);
  } else {
    // React Native sends a file given as { uri, name, type } straight from disk.
    form.append("file", { uri: photo.uri, name: photo.name, type: photo.type } as unknown as Blob);
  }

  let response: Response;
  try {
    response = await fetch(ticket.upload_url, { method: "POST", body: form });
  } catch {
    throw new UploadError("We couldn't upload that. Check your connection and try again.");
  }
  if (!response.ok) throw new UploadError("The upload was refused. Please try another photo.");

  return ((await response.json()) as UploadedImage).public_id;
}
