import { useState, useEffect, useCallback } from "react";
import { teamService } from "../services/team.service.js";
import { showToast } from "../../../shared/utils/toast.js";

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
            username: u.username || (u.email ? u.email.split("@")[0] : ""),
            email: u.email,
            role: u.jobTitle || u.role || "Team Member",
            avatar: u.avatar || null,
            status: u.isActive !== false ? "online" : "offline",
            department: u.jobTitle?.includes("Design")
              ? "Design"
              : u.jobTitle?.includes("DevOps")
              ? "DevOps"
              : "Engineering",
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
      if (invited) {
        const mapped = {
          id: invited._id || invited.id || `invited-${Date.now()}`,
          _id: invited._id || invited.id,
          name: invited.name || newMember.name,
          username:
            invited.username ||
            (invited.email ? invited.email.split("@")[0] : ""),
          email: invited.email,
          role: invited.jobTitle || invited.role || "Team Member",
          avatar: invited.avatar || null,
          status: "online",
          department: "Engineering",
        };
        sharedMembersList = [mapped, ...sharedMembersList];
        notifyListeners();
        showToast.success(`Invitation sent to ${invited.email || newMember.email}`);
        return mapped;
      }
      return res;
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
