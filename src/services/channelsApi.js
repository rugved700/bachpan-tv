const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function isApiConfigured() {
  return Boolean(API_BASE);
}

async function readJsonSafe(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { error: text };
  }
}

async function apiRequest(path, { method = 'GET', token = null, body = null } = {}) {
  if (!API_BASE) {
    throw new Error('VITE_API_URL is not configured.');
  }

  const headers = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });

  const data = await readJsonSafe(res);
  if (!res.ok) {
    const message = data?.error || `Request failed (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function fetchAllChannels() {
  return apiRequest('/channels');
}

export async function fetchAdminStatus() {
  return apiRequest('/admin/status');
}

export async function fetchAdminMe(token) {
  return apiRequest('/admin/me', { token });
}

export async function claimFirstAdmin(token) {
  return apiRequest('/admin/claim', { method: 'POST', token });
}

export async function createChannel(token, payload) {
  return apiRequest('/admin/channels', {
    method: 'POST',
    token,
    body: payload,
  });
}

export async function updateChannel(token, id, payload) {
  return apiRequest(`/admin/channels/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    token,
    body: payload,
  });
}

export async function deleteChannel(token, id) {
  return apiRequest(`/admin/channels/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    token,
  });
}

/**
 * Uploads a video file (.mp4/.webm/.ogg/.mov) directly to Neon Object Storage
 * via a presigned PUT URL (bypasses the ~10 MB Function request body limit)
 * with real-time upload progress callback.
 */
export async function uploadChannelVideo(token, file, era, title, onProgress) {
  if (!API_BASE) {
    throw new Error('VITE_API_URL is not configured.');
  }

  // Step 1: Request a short-lived presigned PUT URL from our admin API
  const { uploadUrl, storageKey, videoUrl, contentType } = await apiRequest(
    '/admin/upload-url',
    {
      method: 'POST',
      token,
      body: {
        era,
        title: title || '',
        fileName: file.name,
        contentType: file.type || '',
        size: file.size,
      },
    }
  );

  // Step 2: Upload bytes directly to Neon Object Storage via PUT
  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl);
    if (contentType) {
      xhr.setRequestHeader('Content-Type', contentType);
    }

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && typeof onProgress === 'function') {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    });

    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        if (typeof onProgress === 'function') onProgress(100);
        resolve();
      } else {
        reject(new Error(`Storage upload failed (${xhr.status})`));
      }
    });

    xhr.addEventListener('error', () => {
      reject(new Error('Network error while uploading video to storage.'));
    });

    xhr.send(file);
  });

  return { storageKey, videoUrl };
}
