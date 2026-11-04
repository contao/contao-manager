<template>
    <div class="user-manager__token" v-if="inline">
        <span>{{ token.client_id }}</span>
        <span>{{ token.scope.toUpperCase() }}</span>
        <button type="button" class="widget-button widget-button--small widget-button--inline widget-button--alert widget-button--trash" @click="deleteToken(token)">
            {{ $t('ui.user-manager.delete') }}
        </button>
    </div>

    <div class="user-manager__item" v-else>
        <div class="user-manager__ribbon">{{ $t('ui.user-manager.token') }}</div>
        <div class="user-manager__username">{{ $t('ui.user-manager.client_id', { client_id: token.client_id }) }}</div>
        <user-scope readonly label="Permissions" :model-value="token.scope" class="user-manager__scope" />
        <div class="user-manager__spacer"></div>

        <button class="widget-button widget-button--alert widget-button--trash" @click="deleteToken">
            {{ $t('ui.user-manager.delete') }}
        </button>
    </div>
</template>

<script>
import UserScope from '@/components/routes/Users/UserScope.vue';

export default {
    components: { UserScope },

    props: {
        token: Object,
        inline: Boolean,
    },

    methods: {
        async deleteToken() {
            if (confirm(this.$t('ui.user-manager.tokenDeleteConfirm', { client_id: this.token.client_id }))) {
                await this.$request.delete(`api/users/${this.token.username}/tokens/${this.token.id}`);
                this.$notify.success(this.$t('ui.user-manager.tokenDeleted', { client_id: this.token.client_id }));
                this.$emit('reload');
            }
        },
    },
};
</script>
