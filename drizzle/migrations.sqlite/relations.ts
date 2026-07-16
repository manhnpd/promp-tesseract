import { relations } from "drizzle-orm/relations";
import { users, prompts, folders, tags, promptTags, promptLikes, subscriptions, vietqrPayments, teams, teamMembers, teamInvites, promptTeamShares, promptComments, promptReviews, stripeConnectAccounts, marketplaceListings, marketplaceSales } from "./schema";

export const promptsRelations = relations(prompts, ({one, many}) => ({
	user: one(users, {
		fields: [prompts.userId],
		references: [users.id]
	}),
	prompt: one(prompts, {
		fields: [prompts.duplicatedFrom],
		references: [prompts.id],
		relationName: "prompts_duplicatedFrom_prompts_id"
	}),
	prompts: many(prompts, {
		relationName: "prompts_duplicatedFrom_prompts_id"
	}),
	folder: one(folders, {
		fields: [prompts.folderId],
		references: [folders.id]
	}),
	promptTags: many(promptTags),
	promptLikes: many(promptLikes),
	promptTeamShares: many(promptTeamShares),
	promptComments: many(promptComments),
	promptReviews: many(promptReviews),
}));

export const usersRelations = relations(users, ({many}) => ({
	prompts: many(prompts),
	tags: many(tags),
	folders: many(folders),
	promptLikes: many(promptLikes),
	subscriptions: many(subscriptions),
	vietqrPayments: many(vietqrPayments),
	teams: many(teams),
	teamMembers: many(teamMembers),
	teamInvites: many(teamInvites),
	promptTeamShares: many(promptTeamShares),
	promptComments: many(promptComments),
	promptReviews: many(promptReviews),
	stripeConnectAccounts: many(stripeConnectAccounts),
	marketplaceListings: many(marketplaceListings),
	marketplaceSales_sellerId: many(marketplaceSales, {
		relationName: "marketplaceSales_sellerId_users_id"
	}),
	marketplaceSales_buyerId: many(marketplaceSales, {
		relationName: "marketplaceSales_buyerId_users_id"
	}),
}));

export const foldersRelations = relations(folders, ({one, many}) => ({
	prompts: many(prompts),
	user: one(users, {
		fields: [folders.userId],
		references: [users.id]
	}),
}));

export const tagsRelations = relations(tags, ({one, many}) => ({
	user: one(users, {
		fields: [tags.userId],
		references: [users.id]
	}),
	promptTags: many(promptTags),
}));

export const promptTagsRelations = relations(promptTags, ({one}) => ({
	tag: one(tags, {
		fields: [promptTags.tagId],
		references: [tags.id]
	}),
	prompt: one(prompts, {
		fields: [promptTags.promptId],
		references: [prompts.id]
	}),
}));

export const promptLikesRelations = relations(promptLikes, ({one}) => ({
	user: one(users, {
		fields: [promptLikes.userId],
		references: [users.id]
	}),
	prompt: one(prompts, {
		fields: [promptLikes.promptId],
		references: [prompts.id]
	}),
}));

export const subscriptionsRelations = relations(subscriptions, ({one}) => ({
	user: one(users, {
		fields: [subscriptions.userId],
		references: [users.id]
	}),
}));

export const vietqrPaymentsRelations = relations(vietqrPayments, ({one}) => ({
	user: one(users, {
		fields: [vietqrPayments.userId],
		references: [users.id]
	}),
}));

export const teamsRelations = relations(teams, ({one, many}) => ({
	user: one(users, {
		fields: [teams.ownerId],
		references: [users.id]
	}),
	teamMembers: many(teamMembers),
	teamInvites: many(teamInvites),
	promptTeamShares: many(promptTeamShares),
}));

export const teamMembersRelations = relations(teamMembers, ({one}) => ({
	user: one(users, {
		fields: [teamMembers.userId],
		references: [users.id]
	}),
	team: one(teams, {
		fields: [teamMembers.teamId],
		references: [teams.id]
	}),
}));

export const teamInvitesRelations = relations(teamInvites, ({one}) => ({
	user: one(users, {
		fields: [teamInvites.invitedBy],
		references: [users.id]
	}),
	team: one(teams, {
		fields: [teamInvites.teamId],
		references: [teams.id]
	}),
}));

export const promptTeamSharesRelations = relations(promptTeamShares, ({one}) => ({
	user: one(users, {
		fields: [promptTeamShares.sharedBy],
		references: [users.id]
	}),
	team: one(teams, {
		fields: [promptTeamShares.teamId],
		references: [teams.id]
	}),
	prompt: one(prompts, {
		fields: [promptTeamShares.promptId],
		references: [prompts.id]
	}),
}));

export const promptCommentsRelations = relations(promptComments, ({one, many}) => ({
	promptComment: one(promptComments, {
		fields: [promptComments.parentId],
		references: [promptComments.id],
		relationName: "promptComments_parentId_promptComments_id"
	}),
	promptComments: many(promptComments, {
		relationName: "promptComments_parentId_promptComments_id"
	}),
	user: one(users, {
		fields: [promptComments.userId],
		references: [users.id]
	}),
	prompt: one(prompts, {
		fields: [promptComments.promptId],
		references: [prompts.id]
	}),
}));

export const promptReviewsRelations = relations(promptReviews, ({one}) => ({
	user: one(users, {
		fields: [promptReviews.reviewerId],
		references: [users.id]
	}),
	prompt: one(prompts, {
		fields: [promptReviews.promptId],
		references: [prompts.id]
	}),
}));

export const stripeConnectAccountsRelations = relations(stripeConnectAccounts, ({one}) => ({
	user: one(users, {
		fields: [stripeConnectAccounts.userId],
		references: [users.id]
	}),
}));

export const marketplaceListingsRelations = relations(marketplaceListings, ({one, many}) => ({
	user: one(users, {
		fields: [marketplaceListings.sellerId],
		references: [users.id]
	}),
	marketplaceSales: many(marketplaceSales),
}));

export const marketplaceSalesRelations = relations(marketplaceSales, ({one}) => ({
	user_sellerId: one(users, {
		fields: [marketplaceSales.sellerId],
		references: [users.id],
		relationName: "marketplaceSales_sellerId_users_id"
	}),
	user_buyerId: one(users, {
		fields: [marketplaceSales.buyerId],
		references: [users.id],
		relationName: "marketplaceSales_buyerId_users_id"
	}),
	marketplaceListing: one(marketplaceListings, {
		fields: [marketplaceSales.listingId],
		references: [marketplaceListings.id]
	}),
}));