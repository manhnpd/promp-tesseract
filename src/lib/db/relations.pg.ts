import { relations } from "drizzle-orm/relations";
import { users, folders, subscriptions, prompts, tags, vietqrPayments, teams, teamInvites, promptComments, stripeConnectAccounts, marketplaceListings, marketplaceSales, promptTags, promptLikes, templateFavorites, teamMembers, promptReviews, promptTeamShares } from "./schema.pg";

export const foldersRelations = relations(folders, ({one, many}) => ({
	user: one(users, {
		fields: [folders.userId],
		references: [users.id]
	}),
	prompts: many(prompts),
}));

export const usersRelations = relations(users, ({many}) => ({
	folders: many(folders),
	subscriptions: many(subscriptions),
	prompts: many(prompts),
	tags: many(tags),
	vietqrPayments: many(vietqrPayments),
	teams: many(teams),
	teamInvites: many(teamInvites),
	promptComments: many(promptComments),
	stripeConnectAccounts: many(stripeConnectAccounts),
	marketplaceListings: many(marketplaceListings),
	marketplaceSales_buyerId: many(marketplaceSales, {
		relationName: "marketplaceSales_buyerId_users_id"
	}),
	marketplaceSales_sellerId: many(marketplaceSales, {
		relationName: "marketplaceSales_sellerId_users_id"
	}),
	promptLikes: many(promptLikes),
	templateFavorites: many(templateFavorites),
	teamMembers: many(teamMembers),
	promptReviews: many(promptReviews),
	promptTeamShares: many(promptTeamShares),
}));

export const subscriptionsRelations = relations(subscriptions, ({one}) => ({
	user: one(users, {
		fields: [subscriptions.userId],
		references: [users.id]
	}),
}));

export const promptsRelations = relations(prompts, ({one, many}) => ({
	user: one(users, {
		fields: [prompts.userId],
		references: [users.id]
	}),
	folder: one(folders, {
		fields: [prompts.folderId],
		references: [folders.id]
	}),
	prompt: one(prompts, {
		fields: [prompts.duplicatedFrom],
		references: [prompts.id],
		relationName: "prompts_duplicatedFrom_prompts_id"
	}),
	prompts: many(prompts, {
		relationName: "prompts_duplicatedFrom_prompts_id"
	}),
	promptComments: many(promptComments),
	promptTags: many(promptTags),
	promptLikes: many(promptLikes),
	promptReviews: many(promptReviews),
	promptTeamShares: many(promptTeamShares),
}));

export const tagsRelations = relations(tags, ({one, many}) => ({
	user: one(users, {
		fields: [tags.userId],
		references: [users.id]
	}),
	promptTags: many(promptTags),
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
	teamInvites: many(teamInvites),
	teamMembers: many(teamMembers),
	promptTeamShares: many(promptTeamShares),
}));

export const teamInvitesRelations = relations(teamInvites, ({one}) => ({
	team: one(teams, {
		fields: [teamInvites.teamId],
		references: [teams.id]
	}),
	user: one(users, {
		fields: [teamInvites.invitedBy],
		references: [users.id]
	}),
}));

export const promptCommentsRelations = relations(promptComments, ({one, many}) => ({
	prompt: one(prompts, {
		fields: [promptComments.promptId],
		references: [prompts.id]
	}),
	user: one(users, {
		fields: [promptComments.userId],
		references: [users.id]
	}),
	promptComment: one(promptComments, {
		fields: [promptComments.parentId],
		references: [promptComments.id],
		relationName: "promptComments_parentId_promptComments_id"
	}),
	promptComments: many(promptComments, {
		relationName: "promptComments_parentId_promptComments_id"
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
	marketplaceListing: one(marketplaceListings, {
		fields: [marketplaceSales.listingId],
		references: [marketplaceListings.id]
	}),
	user_buyerId: one(users, {
		fields: [marketplaceSales.buyerId],
		references: [users.id],
		relationName: "marketplaceSales_buyerId_users_id"
	}),
	user_sellerId: one(users, {
		fields: [marketplaceSales.sellerId],
		references: [users.id],
		relationName: "marketplaceSales_sellerId_users_id"
	}),
}));

export const promptTagsRelations = relations(promptTags, ({one}) => ({
	prompt: one(prompts, {
		fields: [promptTags.promptId],
		references: [prompts.id]
	}),
	tag: one(tags, {
		fields: [promptTags.tagId],
		references: [tags.id]
	}),
}));

export const promptLikesRelations = relations(promptLikes, ({one}) => ({
	prompt: one(prompts, {
		fields: [promptLikes.promptId],
		references: [prompts.id]
	}),
	user: one(users, {
		fields: [promptLikes.userId],
		references: [users.id]
	}),
}));

export const templateFavoritesRelations = relations(templateFavorites, ({one}) => ({
	user: one(users, {
		fields: [templateFavorites.userId],
		references: [users.id]
	}),
}));

export const teamMembersRelations = relations(teamMembers, ({one}) => ({
	team: one(teams, {
		fields: [teamMembers.teamId],
		references: [teams.id]
	}),
	user: one(users, {
		fields: [teamMembers.userId],
		references: [users.id]
	}),
}));

export const promptReviewsRelations = relations(promptReviews, ({one}) => ({
	prompt: one(prompts, {
		fields: [promptReviews.promptId],
		references: [prompts.id]
	}),
	user: one(users, {
		fields: [promptReviews.reviewerId],
		references: [users.id]
	}),
}));

export const promptTeamSharesRelations = relations(promptTeamShares, ({one}) => ({
	prompt: one(prompts, {
		fields: [promptTeamShares.promptId],
		references: [prompts.id]
	}),
	team: one(teams, {
		fields: [promptTeamShares.teamId],
		references: [teams.id]
	}),
	user: one(users, {
		fields: [promptTeamShares.sharedBy],
		references: [users.id]
	}),
}));