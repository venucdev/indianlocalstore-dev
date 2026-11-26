import { useRef, useState } from "react";

import type { UploadPurpose } from "@ils/shared";

import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { ApiError } from "~/lib/api-client";
import { UploadError, uploadImage } from "~/lib/upload";

interface PhotoPickerProps {
  label: string;
  hint: string;
  purpose: UploadPurpose;
  /** The photo shown now, if there is one. */
  imageUrl: string | null;
  /** Called with the new photo's id once it is uploaded. The parent saves it. */
  onUploaded: (publicId: string) => Promise<unknown>;
  /** Called to take the photo off. Leave out where a photo can only be replaced. */
  onRemove?: () => Promise<unknown>;
}

export function PhotoPicker({
  label,
  hint,
  purpose,
  imageUrl,
  onUploaded,
  onRemove,
}: PhotoPickerProps) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError(undefined);
    try {
      await work();
    } catch (problem) {
      const known = problem instanceof UploadError || problem instanceof ApiError;
      setError(known ? problem.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function handleChosen(file: File | undefined) {
    if (!file) return;
    void run(async () => onUploaded(await uploadImage(file, purpose)));
    // Choosing the same file again should still count as a choice.
    if (input.current) input.current.value = "";
  }

  return (
    <div className="photo-picker">
      <div className="photo-picker__preview">
        {imageUrl ? <img src={imageUrl} alt={label} /> : <Icon name="storefront" />}
      </div>
      <div className="photo-picker__body">
        <h3 className="photo-picker__label">{label}</h3>
        <p className="photo-picker__hint">{hint}</p>
        <div className="photo-picker__actions">
          <Button variant="tonal" loading={busy} onClick={() => input.current?.click()}>
            {imageUrl ? "Change photo" : "Add photo"}
          </Button>
          {imageUrl && onRemove && (
            <Button variant="text" disabled={busy} onClick={() => void run(onRemove)}>
              Remove
            </Button>
          )}
        </div>
        {error && (
          <p className="form-message form-message--error" role="alert">
            {error}
          </p>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="visually-hidden"
        aria-label={`Choose ${label.toLowerCase()}`}
        onChange={(event) => handleChosen(event.target.files?.[0])}
      />
    </div>
  );
}
