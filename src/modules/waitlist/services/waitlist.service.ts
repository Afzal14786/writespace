import { waitlistRepository } from "../repositories/waitlist.repository";

class WaitlistService {
  /**
   * Adds a visitor to the Writespace waitlist.
   *
   * Email normalization is repeated here as a defensive measure,
   * so the repository always receives a consistent email address.
   */
  async join(email: string) {
    const normalizedEmail = email.trim().toLowerCase();

    const created = await waitlistRepository.create(normalizedEmail);

    return {
      email: normalizedEmail,
      created,
    };
  }

  /**
   * Retrieves all registered waitlist subscribers.
   *
   * Access control is handled by the controller and authentication
   * middleware before this method is called.
   */
  async getSubscribers() {
    return waitlistRepository.findAll();
  }
}

export const waitlistService = new WaitlistService();
