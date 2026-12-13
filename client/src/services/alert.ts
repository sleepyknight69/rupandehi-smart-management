export interface AlertDetails {
  title?: string;
  message: string;
  type?: 'error' | 'warning' | 'info' | 'success';
}

/**
 * Translates technical error messages, HTTP status codes, and SQL jargon
 * into clear, simple, client-friendly language that anyone can understand.
 */
export function getFriendlyErrorMessage(err: any): string {
  if (!err) return 'Something went wrong. Please check your input and try again.';

  let raw = '';
  if (typeof err === 'string') {
    raw = err;
  } else if (err?.response?.data?.error) {
    raw = String(err.response.data.error);
  } else if (err?.error) {
    raw = String(err.error);
  } else if (err?.message) {
    raw = String(err.message);
  }

  const lower = raw.toLowerCase().trim();

  // Specific constraint messages translated simply
  if (lower.includes('item_type')) {
    return 'Please select a valid item type (Book or Stationery).';
  }
  if (lower.includes('tax_category')) {
    return 'Please select a valid tax category (Exempt or 13% VAT).';
  }

  // 1. Connection / Network errors
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('econnrefused') ||
    lower.includes('network error') ||
    lower.includes('connection refused') ||
    lower.includes('internet')
  ) {
    return 'Cannot reach the main server. Please check your Wi-Fi connection and make sure the primary laptop is running.';
  }

  // 2. Login / Authentication & Password
  if (
    lower.includes('invalid username or password') ||
    lower.includes('invalid credentials') ||
    lower.includes('wrong password') ||
    lower.includes('password does not match')
  ) {
    return 'The username or password you entered is incorrect. Please check spelling and try again.';
  }
  if (
    lower.includes('session') ||
    lower.includes('unauthorized') ||
    lower.includes('token') ||
    lower.includes('jwt') ||
    lower.includes('expired')
  ) {
    return 'Your session has timed out. Please log in again to continue.';
  }

  // 3. Fiscal Year Date & Status
  if (lower.includes('closed') && (lower.includes('fiscal') || lower.includes('year') || lower.includes('fy'))) {
    return 'This fiscal year is officially closed. New invoices or accounting entries cannot be saved in a closed year.';
  }
  if (
    lower.includes('outside active fiscal year') ||
    lower.includes('outside fiscal year') ||
    lower.includes('falls outside')
  ) {
    return raw;
  }

  // 4. Insufficient Stock
  if (
    lower.includes('negative stock') ||
    lower.includes('insufficient stock') ||
    lower.includes('out of stock') ||
    lower.includes('shortage')
  ) {
    return raw;
  }

  // 5. Duplicates / Unique Constraints
  if (
    lower.includes('already exists') ||
    lower.includes('duplicate') ||
    lower.includes('unique constraint') ||
    lower.includes('unique')
  ) {
    return 'A record with this name, code, or bill/invoice number already exists. Please choose a different number or title.';
  }

  // 6. Foreign Key & Linked Data Restrictions
  if (lower.includes('foreign key constraint failed')) {
    return 'One of the selected accounts, items, or units is invalid or missing. Please re-select the account and items.';
  }
  if (
    lower.includes('cannot delete') ||
    lower.includes('in use') ||
    lower.includes('referenced') ||
    lower.includes('foreign key')
  ) {
    return 'This item or account cannot be removed because it is already linked to existing bills or vouchers.';
  }

  // 7. Check Constraints
  if (lower.includes('check constraint failed')) {
    return 'One of the values entered does not match the allowed options. Please review your entries and try again.';
  }

  // 8. General Database / SQL errors (Fallback)
  if (
    lower.includes('syntax error') ||
    lower.includes('sqlite_') ||
    lower.includes('sqliteerror') ||
    lower.includes('no such table') ||
    lower.includes('no such column')
  ) {
    return 'The system encountered an internal data issue. Please refresh the page and try again.';
  }

  // 9. Server 500 / unexpected errors
  if (
    lower.includes('status 500') ||
    lower.includes('internal server error') ||
    lower.includes('operational error') ||
    lower.includes('unexpected')
  ) {
    return 'The server could not process this request right now. Please wait a few seconds and try again.';
  }

  // 10. Validation: Missing required fields
  if (lower.includes('required') || lower.includes('missing') || lower.includes('cannot be empty')) {
    return raw.replace(/_/g, ' ');
  }

  // If already user-friendly clear English (up to 300 characters)
  if (raw.length > 0 && raw.length < 350 && !lower.includes('sqlite_') && !lower.includes('syntaxerror') && !lower.includes('pragma')) {
    return raw;
  }

  return 'Unable to complete this action. Please review your entries and try again.';
}

/**
 * Fires an immediate popup alert across the entire application.
 */
export function showPopupAlert(
  message: string,
  title: string = 'Notice',
  type?: 'error' | 'warning' | 'info' | 'success'
): void {
  if (typeof window !== 'undefined') {
    const friendlyMessage = getFriendlyErrorMessage(message);
    const resolvedType =
      type ||
      (/success|saved|deleted|created|updated|completed|verified|sent|restored|cleared|posted|added|removed/i.test(title)
        ? 'success'
        : 'error');

    window.dispatchEvent(
      new CustomEvent('rsm_popup_alert', {
        detail: {
          title,
          message: friendlyMessage,
          type: resolvedType
        }
      })
    );
  }
}
