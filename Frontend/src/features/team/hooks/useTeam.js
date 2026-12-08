import { useState, useEffect, useCallback } from "react";
import { teamService } from "../services/team.service.js";
import { showToast } from "../../../shared/utils/toast.js";
import { onSessionReset } from "../../../shared/api/sessionEvents.js";

let sharedMembersList = [];
const listeners = new Set();
let inFlightTeamPromise = null;
let lastTeamFetchTimestamp = 0;
const TEAM_CACHE_TTL_MS = 20000;

const notifyListeners = () => {
  listeners.forEach((listener) => listener([...sharedMembersList]));
};

export const clearTeamCache = () => {
  sharedMembersList = [];
  lastTeamFetchTimestamp = 0;
  inFlightTeamPromise = null;
  notifyListeners();
};

onSessionReset(clearTeamCache);

/**
 * Feature Hook: useTeam
 * Connects directly to backend registered users (/api/users and /api/team/members).
 * No hardcoded or dummy users.
 */
export function useTeam(options = {}) {
  const { autoFetch = true } = options;
  const [members, setMembers] = useState(sharedMembersList);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const fetchLiveUsers = useCallback(async (force = false) => {
    const isCacheValid = sharedMembersList.length > 0 && Date.now() - lastTeamFetchTimestamp < TEAM_CACHE_TTL_MS;
    if (!force && isCacheValid) {
      return sharedMembersList;
    }

    if (inFlightTeamPromise) {
      return inFlightTeamPromise;
    }

    inFlightTeamPromise = (async () => {
      try {
        if (sharedMembersList.length === 0) {
          setLoading(true);
        }
        setError(null);
        const res = await teamService.getMembers();
        const users = res?.users || res?.data || [];
        if (Array.isArray(users)) {
          const mappedUsers = users.map((u) => ({
            id: u._id || u.id,
            _id: u._id || u.id,
            name: u.name,
            username: u.username || "",
            email: u.email,
            role: u.role || "member",
            jobTitle: u.jobTitle || "Team Member",
            responsibility: u.responsibility || "",
            timezone: u.timezone || "",
            avatar: u.avatar || null,
            status: u.isActive !== false ? "active" : "inactive",
            lastActive: u.lastActive || null,
            department: u.department || "",
          }));

          sharedMembersList = mappedUsers;
          lastTeamFetchTimestamp = Date.now();
          notifyListeners();
          return mappedUsers;
        }
      } catch (err) {
        console.warn("Could not fetch team members from backend:", err.message);
        setError(err.message);
        throw err;
      } finally {
        setLoading(false);
        inFlightTeamPromise = null;
      }
    })();

    return inFlightTeamPromise;
  }, []);

  useEffect(() => {
    listeners.add(setMembers);
    if (autoFetch) {
      fetchLiveUsers().catch(() => {});
    }

    return () => {
      listeners.delete(setMembers);
    };
  }, [autoFetch, fetchLiveUsers]);

  // Invite a team member via backend API
  const inviteMember = async (newMember) => {
    try {
      const res = await teamService.inviteMember(newMember);
      const invited = res?.user || res?.data;
      showToast.success(
        res?.message || `Invitation sent to ${invited?.email || newMember.email}`
      );
      await fetchLiveUsers(true).catch(() => {});
      return invited || res;
    } catch (err) {
      showToast.error(err, "Failed to invite team member");
      throw err;
    }
  };

  return {
    members,
    loading,
    error,
    refreshMembers: fetchLiveUsers,
    inviteMember,
  };
}
