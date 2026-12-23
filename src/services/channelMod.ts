import { type Message, PermissionsBitField } from 'discord.js';
import { config } from '../config.ts';
import { audit } from '../utils/audit.ts';
import { handleDiscordError } from './automod.ts';

const BUG_REPORTS_CHANNEL = '761441663397789696';
const MOBILE_BUG_REPORTS_CHANNEL = '1427421373248180324';
const IDEAS_CHANNEL = '761441702753206273';

/**
 * Checks whether the message author has moderator permissions.
 */
function hasModPerms(message: Message<true>): boolean {
	return (
		message.member?.permissions.has(PermissionsBitField.Flags.ManageMessages) ??
		false
	);
}

/**
 * Enforces channel-specific posting rules for bug reports, ideas, and spam links.
 */
export class ChannelModService {
	/**
	 * Runs all channel-specific moderation checks against a guild message.
	 */
	async handleChannelModeration(message: Message<true>): Promise<void> {
		if (message.guild.id !== config.guildId) return;

		await this.handleSpamLink(message);
		await this.handleBugReportsChannel(message);
		await this.handleMobileBugReportsChannel(message);
		await this.handleIdeasChannel(message);
	}

	/**
	 * Deletes messages containing known Google Play spam links.
	 */
	private async handleSpamLink(message: Message<true>): Promise<void> {
		if (!config.features.googlePlaySpamMod) return;

		if (
			message.content.includes(
				'Checkout this game I am playing https://play.google.com',
			)
		) {
			if (!(await this.deleteMessage(message))) return;
			audit('moderation.google_play_spam', {
				action: 'delete',
				channelId: message.channel.id,
				guildId: message.guildId,
				userId: message.author.id,
			});
		}
	}

	/**
	 * Enforces the "Report:" prefix format in the bug reports channel.
	 */
	private async handleBugReportsChannel(message: Message<true>): Promise<void> {
		if (!config.features.bugReportFormat) return;
		if (message.channel.id !== BUG_REPORTS_CHANNEL) return;
		if (message.content.toLowerCase().startsWith('report:')) return;
		if (hasModPerms(message)) return;

		if (!(await this.deleteMessage(message))) return;
		audit('channel.bug_report_rejected', {
			channelId: message.channel.id,
			guildId: message.guildId,
			userId: message.author.id,
		});

		message.member
			?.send({
				content:
					'Hey, it appears you posted in the bug reports channel with out the proper format. If your message was a bug report, please edit it to include "report:" , preferably including the game version and patch letter, and resend it to the bug reports channel, thanks! \n\n Message Copy: ' +
					message.content,
			})
			.catch(handleDiscordError);

		message.channel
			.send({
				content:
					'Please only use this channel for bug reports. All messages should start with "Report:". Discussions should be had in <#760967463684276278>. If you have more information you want to add, like the game version and patch letter, please edit your report with more details. If your message was a report, a copy of it has been sent to your DM\'s.',
			})
			.then(console.log)
			.catch(console.error);
	}

	/**
	 * Enforces the "Report Android:" or "Report IOS:" prefix format in the
	 * mobile bug reports channel.
	 */
	private async handleMobileBugReportsChannel(
		message: Message<true>,
	): Promise<void> {
		if (!config.features.mobileBugReportFormat) return;
		if (message.channel.id !== MOBILE_BUG_REPORTS_CHANNEL) return;

		const lc = message.content.toLowerCase();
		if (lc.startsWith('report android:') || lc.startsWith('report ios:'))
			return;
		if (hasModPerms(message)) return;

		if (!(await this.deleteMessage(message))) return;
		audit('channel.mobile_bug_report_rejected', {
			channelId: message.channel.id,
			guildId: message.guildId,
			userId: message.author.id,
		});

		message.member
			?.send({
				content:
					'Hey, it appears you posted in the mobile bug reports channel without the proper format. If your message was a bug report, please edit it to include "Report Android:" or "Report IOS:" and resend it to the mobile bug reports channel, thanks! \n\n Message Copy: ' +
					message.content,
			})
			.catch(handleDiscordError);

		message.channel
			.send({
				content:
					'Please only use this channel for bug reports for the Mobile v46 Update. All messages should start with "Report Android:" or "Report IOS:" . Discussions should be had in <#760967463684276278>. If you have more information you want to add please edit your report with more details. If your message was a report, a copy of it has been sent to your DM\'s.',
			})
			.then(console.log)
			.catch(console.error);
	}

	/**
	 * Enforces the "Idea:" or "Suggestion:" prefix format in the ideas channel,
	 * and adds reaction voting to properly formatted ideas.
	 */
	private async handleIdeasChannel(message: Message<true>): Promise<void> {
		if (!config.features.ideaFormat) return;
		if (message.channel.id !== IDEAS_CHANNEL) return;

		const lc = message.content.toLowerCase();
		if (lc.startsWith('idea:') || lc.startsWith('suggestion:')) {
			try {
				await message.react('\u{1F44D}');
				await message.react('\u{1F44E}');
			} catch (error) {
				handleDiscordError(error);
			}
			audit('channel.idea_accepted', {
				channelId: message.channel.id,
				guildId: message.guildId,
				userId: message.author.id,
			});
			return;
		}

		if (hasModPerms(message)) return;

		if (!(await this.deleteMessage(message))) return;
		audit('channel.idea_rejected', {
			channelId: message.channel.id,
			guildId: message.guildId,
			userId: message.author.id,
		});

		message.member
			?.send({
				content:
					'Hey, it appears you posted in the ideas and suggestions channel with out the proper format. If your message was an idea, please edit it to include "idea:" and resend it to the ideas channel, thanks! \n\n Message Copy:' +
					message.content,
			})
			.catch(handleDiscordError);

		message.channel
			.send({
				content:
					'Please only use this channel for ideas and suggestions. All messages should start with "Idea:". Discussions should be had in <#760967463684276278>. If you have more information you want to add, please edit your idea with more details.',
			})
			.then(console.log)
			.catch(console.error);
	}

	/**
	 * Deletes a message. Returns false if it could not be deleted or was already gone.
	 */
	private async deleteMessage(message: Message): Promise<boolean> {
		try {
			await message.delete();
			return true;
		} catch (error) {
			handleDiscordError(error);
			return false;
		}
	}
}
